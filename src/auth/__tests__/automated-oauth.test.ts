import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  isClaudeLoggedIn,
  isCodexLoggedIn,
  logoutClaude,
  logoutCodex,
  loginCodex,
  loginClaude
} from '../automated-oauth.js'

vi.mock('fs/promises', () => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
  rm: vi.fn(),
  mkdir: vi.fn(),
  unlink: vi.fn()
}))

vi.mock('child_process', () => ({
  exec: vi.fn((command: string, callback?: (error: Error | null, stdout: string, stderr: string) => void) => {
    callback?.(null, '', '')
  }),
  spawn: vi.fn(() => {
    const listeners: Record<string, Function[]> = {}
    const on = (event: string, fn: Function) => { (listeners[event] ??= []).push(fn) }
    // Emit 'close' with code 0 on next tick so spawnPromise resolves
    setTimeout(() => listeners['close']?.forEach(fn => fn(0)), 0)
    return {
      stdout: { on: vi.fn() },
      stderr: { on: vi.fn() },
      on,
      kill: vi.fn()
    }
  })
}))

vi.mock('../keychain.js', () => ({
  getCredential: vi.fn(),
  storeCredential: vi.fn(),
  getClaudeToken: vi.fn()
}))

describe('auth helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('isClaudeLoggedIn', () => {
    it('returns true when oauthAccount exists in config', async () => {
      const { readFile } = await import('fs/promises')
      const { getClaudeToken } = await import('../keychain.js')
      vi.mocked(getClaudeToken).mockResolvedValue(null)
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({
        oauthAccount: { accountUuid: 'test-uuid' }
      }))

      const result = await isClaudeLoggedIn()
      expect(result).toBe(true)
    })

    it('returns false when config has no oauthAccount', async () => {
      const { readFile } = await import('fs/promises')
      const { getClaudeToken } = await import('../keychain.js')
      vi.mocked(getClaudeToken).mockResolvedValue(null)
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({}))

      const result = await isClaudeLoggedIn()
      expect(result).toBe(false)
    })

    it('returns false when config file does not exist', async () => {
      const { readFile } = await import('fs/promises')
      const { getClaudeToken } = await import('../keychain.js')
      vi.mocked(getClaudeToken).mockResolvedValue(null)
      vi.mocked(readFile).mockRejectedValue(new Error('ENOENT'))

      const result = await isClaudeLoggedIn()
      expect(result).toBe(false)
    })
  })

  describe('isCodexLoggedIn', () => {
    it('returns true when codex login status succeeds', async () => {
      const result = await isCodexLoggedIn()
      expect(result).toBe(true)
    })

    it('returns false when codex login status fails', async () => {
      const { exec } = await import('child_process')
      vi.mocked(exec).mockImplementationOnce((command, callback) => {
        callback?.(new Error('not logged in'), '', '')
        return undefined as any
      })

      const result = await isCodexLoggedIn()
      expect(result).toBe(false)
    })
  })

  describe('logoutClaude', () => {
    it('removes oauthAccount from config and returns true', async () => {
      const { readFile, writeFile } = await import('fs/promises')
      vi.mocked(readFile).mockResolvedValue(JSON.stringify({
        oauthAccount: { accountUuid: 'test-uuid' },
        otherConfig: 'value'
      }))
      vi.mocked(writeFile).mockResolvedValue(undefined)

      const result = await logoutClaude()
      expect(result).toBe(true)
      expect(writeFile).toHaveBeenCalled()
    })
  })

  describe('logoutCodex', () => {
    it('calls codex logout', async () => {
      const { exec } = await import('child_process')
      const result = await logoutCodex()
      expect(result).toBe(true)
      expect(exec).toHaveBeenCalled()
    })
  })

  describe('loginCodex/loginClaude', () => {
    it('returns error when Codex CLI is missing', async () => {
      const { exec } = await import('child_process')
      vi.mocked(exec).mockImplementationOnce((command, callback) => {
        if (command.includes('codex --version')) {
          callback?.(new Error('missing'), '', '')
          return undefined as any
        }
        callback?.(null, '', '')
        return undefined as any
      })

      const result = await loginCodex({ quiet: true })
      expect(result.success).toBe(false)
    })

    it('returns error when Claude CLI is missing', async () => {
      const { exec } = await import('child_process')
      vi.mocked(exec).mockImplementationOnce((command, callback) => {
        if (command.includes('claude --version')) {
          callback?.(new Error('missing'), '', '')
          return undefined as any
        }
        callback?.(null, '', '')
        return undefined as any
      })

      const result = await loginClaude({ quiet: true })
      expect(result.success).toBe(false)
    })

  })
})
