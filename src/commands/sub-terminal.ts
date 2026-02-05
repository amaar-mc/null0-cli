import { spawn, ChildProcess } from 'child_process'
import { unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

export interface SubTerminalOptions {
  command: string
  args?: string[]
  env?: NodeJS.ProcessEnv
  cwd?: string
  /** Called with (raw ANSI output, cleaned text) for each chunk from the PTY. */
  onData?: (raw: string, clean: string) => void
  /** Called when the process exits. */
  onExit?: (code: number | null) => void
}

/**
 * A controlled pseudo-terminal (PTY) session.
 *
 * Uses the `script` command (available on macOS & Linux) to create a real PTY.
 * The child process believes it has an interactive terminal, so tools like
 * Claude Code that require a TTY (permission prompts, colored UI, etc.) work
 * normally.
 *
 * I/O topology:
 *   stdin  — piped directly to `script` → forwarded into the PTY (write prompts here)
 *   stdout — NOT piped (`script` does tcgetattr on its own fds; piping them fails).
 *            Instead, `script` records everything to a log file, and a second
 *            `tail -f` child follows that file and delivers output to us.
 *   The visible macOS window (if opened) also `tail -f`s the same log file —
 *   multiple readers on a regular file are fine.
 */
export class SubTerminal {
  private child: ChildProcess | null = null   // the `script` process
  private tailer: ChildProcess | null = null  // `tail -f` that streams the log back to us
  private logPath: string
  private alive = false
  private windowOpened = false
  /** Set to true on first output from the tailer (child is initialised). */
  private ready = false
  /** Writes queued before the child produced any output; flushed on first data. */
  private writeQueue: string[] = []

  constructor(private options: SubTerminalOptions) {
    const id = `${Date.now().toString(36)}-${process.pid}`
    this.logPath = join(tmpdir(), `null0-pty-${id}.log`)
  }

  /**
   * Start the PTY and the log-file follower.
   */
  async start(): Promise<void> {
    const { command, args = [], env = process.env, cwd, onData, onExit } = this.options

    // BSD script (macOS): script -q <file> <command> [args …]
    // GNU script (Linux): script -q -c "<command> [args …]" <file>
    const scriptArgs = process.platform === 'darwin'
      ? ['-q', this.logPath, command, ...args]
      : ['-q', '-c', [command, ...args].join(' '), this.logPath]

    // Pre-create the log file so `tail -f` can open it immediately.
    writeFileSync(this.logPath, '')

    // `script` with stdout/stderr ignored — avoids tcgetattr errors on pipes.
    // stdin is piped so we can write prompts into the PTY.
    this.child = spawn('script', scriptArgs, {
      stdio: ['pipe', 'ignore', 'ignore'],
      env,
      cwd
    })
    this.alive = true

    // EPIPE on stdin is expected when the child exits while we still hold the
    // write end.  Without this handler Node crashes the process.
    this.child.stdin?.on('error', () => {})

    // Follow the log file — this is how we get PTY output back to the caller.
    this.tailer = spawn('tail', ['-n', '+1', '-f', this.logPath], {
      stdio: ['ignore', 'pipe', 'ignore']
    })
    this.tailer.stdout?.setEncoding('utf-8')
    this.tailer.stdout?.on('data', (data: string) => {
      this.drainQueue()
      onData?.(data, stripAnsi(data))
    })

    this.child.on('close', (code) => {
      this.alive = false
      this.tailer?.kill()
      onExit?.(code)
    })

    this.child.on('error', () => {
      this.alive = false
      this.tailer?.kill()
    })
  }

  /**
   * Called on first output from the tailer.  Flushes any writes that were
   * queued while the child was still initialising.
   */
  private drainQueue(): void {
    if (this.ready) return
    this.ready = true
    for (const pending of this.writeQueue) {
      try { this.child?.stdin?.write(pending) } catch {}
    }
    this.writeQueue = []
  }

  /**
   * Open a visible terminal window (macOS only) that shows the PTY output
   * in real time.  Tries iTerm2 first; falls back to Terminal.app.
   */
  async openVisibleWindow(): Promise<boolean> {
    if (process.platform !== 'darwin' || this.windowOpened) return false

    const escaped = this.logPath.replace(/'/g, "\\'")

    const applescript = [
      'try',
      '  tell application "iTerm2"',
      '    create window new',
      '    tell current window',
      '      tell current session',
      '        set title to "null0 ─ Claude Code"',
      `        write text "clear; tail -f '${escaped}'"`,
      '      end tell',
      '    end tell',
      '    activate',
      '  end tell',
      'on error',
      '  tell application "Terminal"',
      `    do script "clear; tail -f '${escaped}'"`,
      '    activate',
      '  end tell',
      'end try'
    ].join('\n')

    try {
      spawn('osascript', ['-e', applescript])
      this.windowOpened = true
      return true
    } catch {
      return false
    }
  }

  /** Write raw bytes to the PTY stdin (simulates keyboard input). */
  write(text: string): boolean {
    if (!this.alive) return false
    if (!this.ready) {
      this.writeQueue.push(text)
      return true
    }
    try {
      return this.child?.stdin?.write(text) ?? false
    } catch {
      return false
    }
  }

  /** Send a line of text followed by a newline (simulates typing + Enter). */
  sendLine(text: string): boolean {
    return this.write(text + '\n')
  }

  /** Send a control key by its name. */
  sendKey(key: 'enter' | 'ctrl-c' | 'ctrl-d' | 'up' | 'down'): void {
    const map: Record<string, string> = {
      enter: '\n',
      'ctrl-c': '\x03',
      'ctrl-d': '\x04',
      up: '\x1b[A',
      down: '\x1b[B'
    }
    this.write(map[key] ?? '')
  }

  /** Whether the underlying process is still running. */
  get isAlive(): boolean { return this.alive }

  /** Path to the PTY's recorded log file. */
  get logFilePath(): string { return this.logPath }

  /** Terminate the PTY, the tailer, and schedule log-file cleanup. */
  kill(): void {
    if (this.child) {
      this.child.kill('SIGTERM')
      const child = this.child
      setTimeout(() => { try { child.kill('SIGKILL') } catch {} }, 500)
    }
    if (this.tailer) {
      this.tailer.kill()
    }
    // The visible window's tail -f may still have the file open; give it a moment.
    setTimeout(() => { try { unlinkSync(this.logPath) } catch {} }, 1500)
  }
}

/** Strip ANSI/VT escape sequences and normalise line endings. */
function stripAnsi(s: string): string {
  return s
    .replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '')   // CSI sequences  (colours, cursor …)
    .replace(/\x1b\][^\x07]*\x07/g, '')       // OSC sequences  (window title …)
    .replace(/\x1b[PX^_][\s\S]*?\x1b\\/g, '') // DCS / SOS / APC / PM
    .replace(/\x1b[^[\]PX^_]/g, '')           // simple two-byte escapes
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
}
