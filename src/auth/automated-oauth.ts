import { exec, spawn } from 'child_process'
import { promisify } from 'util'
import { readFile } from 'fs/promises'
import { homedir } from 'os'
import { join } from 'path'
import { getCredential, getClaudeToken } from './keychain.js'

const execAsync = promisify(exec)
const AUTH_TIMEOUT_MS = 120000

function spawnPromise(command: string, args: string[], options: { env?: NodeJS.ProcessEnv; timeout?: number } = {}): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], env: options.env })
    let stdout = ''
    let stderr = ''
    child.stdout?.on('data', (d: Buffer) => { stdout += d.toString() })
    child.stderr?.on('data', (d: Buffer) => { stderr += d.toString() })
    const timer = options.timeout ? setTimeout(() => {
      child.kill()
      const err: any = new Error('Process timed out')
      err.code = null; err.stdout = stdout; err.stderr = stderr
      reject(err)
    }, options.timeout) : null
    child.on('close', (code) => {
      if (timer) clearTimeout(timer)
      if (code === 0) { resolve({ stdout, stderr }); return }
      const err: any = new Error(`Process exited with code ${code}`)
      err.code = code; err.stdout = stdout; err.stderr = stderr
      reject(err)
    })
    child.on('error', (err: any) => {
      if (timer) clearTimeout(timer)
      err.stdout = stdout; err.stderr = stderr
      reject(err)
    })
  })
}

export interface AuthResult {
  success: boolean
  error?: string
}

export interface AuthOptions {
  quiet?: boolean
  verify?: boolean
  force?: boolean
}

export async function checkCLIInstalled(provider: 'claude' | 'codex'): Promise<boolean> {
  try {
    const command = provider === 'claude' ? 'claude --version' : 'codex --version'
    await execAsync(command)
    return true
  } catch {
    return false
  }
}

export async function isClaudeLoggedIn(): Promise<boolean> {
  try {
    const token = await getClaudeToken()
    if (token) return true
  } catch {
    // ignore and fallback to other signals
  }

  // Claude Code stores auth in the OS credential store and keeps a small local config file.
  // We use the config file as a lightweight, non-invasive signal.
  try {
    const configPath = join(homedir(), '.claude.json')
    const configContent = await readFile(configPath, 'utf-8')
    const config = JSON.parse(configContent)
    return Boolean(config.oauthAccount?.accountUuid)
  } catch {
    // ignore and fallback to other signals
  }

  try {
    const configPath = join(homedir(), 'Library', 'Application Support', 'Claude', 'config.json')
    const configContent = await readFile(configPath, 'utf-8')
    const config = JSON.parse(configContent)
    return Array.isArray(config['oauth:tokenCache']) && config['oauth:tokenCache'].length > 0
  } catch {
    return false
  }
}

export async function isCodexLoggedIn(): Promise<boolean> {
  try {
    await execAsync('codex login status')
    return true
  } catch {
    return false
  }
}


function stripClaudeAuthEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const next = { ...env }
  delete next.CLAUDE_CODE_API_KEY
  delete next.CLAUDE_CODE_OAUTH_TOKEN
  delete next.ANTHROPIC_API_KEY
  delete next.ANTHROPIC_AUTH_TOKEN
  delete next.CLAUDE_CODE_USE_BEDROCK
  delete next.CLAUDE_CODE_USE_VERTEX
  return next
}

export async function buildClaudeEnv(): Promise<NodeJS.ProcessEnv> {
  const env = stripClaudeAuthEnv(process.env)

  // Get the OAuth token from setup-token
  const oauthToken = await getClaudeToken()

  if (oauthToken) {
    // Set CLAUDE_CODE_OAUTH_TOKEN for CLI to use
    env.CLAUDE_CODE_OAUTH_TOKEN = oauthToken
    return env
  }

  return env
}

async function runClaudeLoginInteractive(): Promise<AuthResult> {
  const installed = await checkCLIInstalled('claude')
  if (!installed) {
    return {
      success: false,
      error: 'Claude Code CLI not installed. Install from: https://claude.ai/download'
    }
  }

  const env = {
    ...stripClaudeAuthEnv(process.env),
    NO_COLOR: '1',
    TERM: 'dumb',
    CI: '1'
  }

  const runLoginProcess = (command: string, args: string[]): Promise<AuthResult> => new Promise((resolve) => {
    let settled = false
    let poll: NodeJS.Timeout | null = null
    let validating = false
    const finalize = (result: AuthResult) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      if (poll) {
        clearInterval(poll)
      }
      resolve(result)
    }

    const child = spawn(command, args, {
      stdio: ['pipe', 'ignore', 'ignore'],
      env,
      windowsHide: true
    })

    const timeout = setTimeout(() => {
      try {
        child.kill()
      } catch {}
      finalize({ success: false, error: 'Authentication timed out after 2 minutes. Please try again.' })
    }, AUTH_TIMEOUT_MS)

    child.on('error', (err) => {
      finalize({
        success: false,
        error: `Failed to start Claude login. ${err.message}`
      })
    })

    poll = setInterval(async () => {
      if (await isClaudeLoggedIn()) {
        try {
          child.kill()
        } catch {}
        finalize({ success: true })
        return
      }

      if (!validating) {
        validating = true
        try {
          const validation = await validateClaudeAuth()
          if (validation.ok) {
            try {
              child.kill()
            } catch {}
            finalize({ success: true })
          }
        } finally {
          validating = false
        }
      }
    }, 1200)

    const sendLogin = () => {
      try {
        child.stdin?.write('/login\n')
      } catch {}
    }
    setTimeout(sendLogin, 400)
    setTimeout(sendLogin, 2000)

    child.on('exit', (code) => {
      if (settled) return
      const message = code === 0
        ? 'Claude login exited before authentication completed.'
        : `Claude login exited with code ${code}.`
      finalize({ success: false, error: message })
    })
  })

  if (process.platform === 'win32') {
    return runLoginProcess('claude', [])
  }

  const scriptArgs = process.platform === 'darwin'
    ? ['-q', '/dev/null', 'claude']
    : ['-q', '-c', 'claude', '/dev/null']

  const result = await runLoginProcess('script', scriptArgs)
  if (result.success) {
    return result
  }

  if (/Failed to start Claude login\. spawn script/i.test(result.error || '')) {
    return runLoginProcess('claude', [])
  }

  return result
}

async function validateClaudeAuth(envOverride?: NodeJS.ProcessEnv): Promise<{ ok: boolean; error?: string }> {
  try {
    const oauthToken = await getClaudeToken()
    if (!oauthToken) {
      return { ok: false, error: 'No Claude token found' }
    }

    const env = envOverride ?? await buildClaudeEnv()
    try {
      await spawnPromise('claude', ['-p', 'hi', '--output-format', 'text'], { env, timeout: 15000 })
      return { ok: true }
    } catch (childError: any) {
      const stderr = (childError.stderr || '').toString().trim()
      const stdout = (childError.stdout || '').toString().trim()
      const message = stderr || stdout || `Validation failed with code ${childError.code ?? 'unknown'}`
      return { ok: false, error: message }
    }
  } catch (error: any) {
    return { ok: false, error: error?.message || 'Authentication failed' }
  }
}

export async function verifyClaudeAuth(): Promise<AuthResult> {
  const validation = await validateClaudeAuth()
  if (validation.ok) {
    return { success: true }
  }
  return { success: false, error: validation.error || 'Claude authentication failed' }
}

export async function loginClaude(options: AuthOptions = {}): Promise<AuthResult> {
  const installed = await checkCLIInstalled('claude')
  if (!installed) {
    return {
      success: false,
      error: 'Claude Code CLI not installed. Install from: https://claude.ai/download'
    }
  }

  if (!options.force) {
    if (await isClaudeLoggedIn()) {
      if (options.verify) {
        const validation = await validateClaudeAuth()
        if (validation.ok) {
          return { success: true }
        }
        return {
          success: false,
          error: validation.error || 'Claude validation failed'
        }
      }
      return { success: true }
    }
  }

  const result = await runClaudeLoginInteractive()
  if (!result.success) {
    return result
  }

  if (options.verify) {
    const validation = await validateClaudeAuth()
    if (!validation.ok) {
      return {
        success: false,
        error: validation.error || 'Claude authentication could not be validated.'
      }
    }
  }

  return { success: true }
}

export async function loginCodex(options: AuthOptions = {}): Promise<AuthResult> {
  const quiet = options.quiet ?? false

  const installed = await checkCLIInstalled('codex')
  if (!installed) {
    return {
      success: false,
      error: 'Codex CLI not installed. Install from: https://openai.com/codex'
    }
  }

  if (await isCodexLoggedIn()) {
    return { success: true }
  }

  return new Promise((resolve) => {
    let stderr = ''
    const stdio = quiet ? ['ignore', 'ignore', 'pipe'] : 'inherit'
    const loginProcess = spawn('codex', ['login'], {
      stdio,
      env: process.env,
      windowsHide: true
    })

    if (quiet && loginProcess.stderr) {
      loginProcess.stderr.on('data', (data) => {
        stderr += data.toString()
      })
    }

    const timeout = setTimeout(() => {
      loginProcess.kill()
      resolve({
        success: false,
        error: 'Authentication timed out after 2 minutes. Please try again.'
      })
    }, AUTH_TIMEOUT_MS)

    loginProcess.on('exit', async (code) => {
      clearTimeout(timeout)

      if (code === 0) {
        const loggedIn = await isCodexLoggedIn()
        if (loggedIn) {
          resolve({ success: true })
        } else {
          resolve({
            success: false,
            error: 'Authentication completed but Codex credentials were not found. Try `codex login` manually.'
          })
        }
        return
      }

      const message = stderr.trim() || `Authentication failed with exit code ${code}. Please try again.`
      resolve({
        success: false,
        error: message
      })
    })

    loginProcess.on('error', (err) => {
      clearTimeout(timeout)
      resolve({
        success: false,
        error: `Authentication error: ${err.message}`
      })
    })
  })
}

export async function ensureClaudeLogin(options: AuthOptions = {}): Promise<AuthResult> {
  if (await isClaudeLoggedIn()) {
    if (options.verify) {
      const token = await getClaudeToken()
      const validation = await validateClaudeAuth()
      if (validation.ok) {
        return { success: true }
      }
      if (token) {
        return {
          success: false,
          error: validation.error || 'Stored Claude token is invalid. Please re-enter it.'
        }
      }
      const refreshed = await loginClaude({ ...options, force: true, verify: true })
      if (refreshed.success) {
        return refreshed
      }
      return {
        success: false,
        error: refreshed.error || validation.error || 'Claude validation failed'
      }
    }
    return { success: true }
  }
  return loginClaude(options)
}

export async function ensureCodexLogin(options: AuthOptions = {}): Promise<AuthResult> {
  if (await isCodexLoggedIn()) {
    return { success: true }
  }
  return loginCodex(options)
}

export async function logoutClaude(): Promise<boolean> {
  try {
    const { writeFile } = await import('fs/promises')

    try {
      const configPath = join(homedir(), '.claude.json')
      const configContent = await readFile(configPath, 'utf-8')
      const config = JSON.parse(configContent)
      if (config.oauthAccount) {
        delete config.oauthAccount
        await writeFile(configPath, JSON.stringify(config, null, 2))
      }
    } catch {
      // Best-effort cleanup
    }

    return true
  } catch {
    return false
  }
}

export async function logoutCodex(): Promise<boolean> {
  try {
    await execAsync('codex logout')
    return true
  } catch {
    try {
      const { rm } = await import('fs/promises')
      await rm(join(homedir(), '.codex', 'auth.json'), { force: true })
      await rm(join(homedir(), '.openai', 'auth.json'), { force: true })
      return true
    } catch {
      return false
    }
  }
}
