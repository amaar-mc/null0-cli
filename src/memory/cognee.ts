import { spawn } from 'child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { dirname, join } from 'path'
import { getGeminiKey } from '../auth/keychain.js'
import { readConfig } from '../storage/files.js'

const COGNEE_BRIDGE = join(homedir(), '.null0', 'cognee_bridge.py')
const COGNEE_DATA_DIR = join(homedir(), '.null0', '.cognee')
const COGNEE_LOGS_DIR = join(COGNEE_DATA_DIR, 'logs')
const COGNEE_DATA_ROOT = join(COGNEE_DATA_DIR, 'data')
const COGNEE_SYSTEM_ROOT = join(COGNEE_DATA_DIR, 'system')
const COGNEE_CACHE_ROOT = join(COGNEE_DATA_DIR, 'cache')
const COGNEE_BRIDGE_VERSION = '1.3.0'
const COGNEE_REFRESH_DEBOUNCE_MS = 30000
const COGNEE_DEFAULT_VENV = join(homedir(), '.null0', 'cognee-venv', 'bin', 'python')
const COGNEE_ALT_VENV = join(homedir(), '.null0', 'cognee-venv-313', 'bin', 'python')
const COGNEE_STATUS_TTL_MS = 60000
const DEBUG = process.env.NULL0_DEBUG === 'true'

const COGNEE_BRIDGE_CONTENT = `#!/usr/bin/env python3
# null0_cognee_bridge_version: ${COGNEE_BRIDGE_VERSION}
"""
cognee_bridge.py — Python bridge between null0 (Node.js) and cognee (Python).

Usage:
    python3 cognee_bridge.py add "text to remember"
    python3 cognee_bridge.py search "query"
    python3 cognee_bridge.py cognify
    python3 cognee_bridge.py memify

Environment variables (passed by Node.js wrapper):
    COGNEE_LLM_KEY — API key for LLM (Gemini/OpenAI)
    COGNEE_LLM_PROVIDER — "gemini" or "openai" (default: gemini)
    COGNEE_LLM_MODEL — model name (default: gemini/gemini-2.0-flash)
    COGNEE_EMBED_PROVIDER — embedding provider (default: gemini)
    COGNEE_EMBED_MODEL — embedding model (default: gemini/text-embedding-004)
    COGNEE_EMBED_DIMENSIONS — embedding dimensions (default: 768)
    COGNEE_EMBED_KEY — embedding API key (defaults to COGNEE_LLM_KEY)
    COGNEE_DATA_DIR — where to store cognee data (default: ~/.null0/.cognee)
    COGNEE_VECTOR_DB_PROVIDER — vector DB provider (optional)
"""

import sys
import json
import os
import asyncio
from pathlib import Path

os.environ.setdefault("COGNEE_MINIMAL_LOGGING", "true")
os.environ.setdefault("COGNEE_CLI_MODE", "true")
os.environ.setdefault("LOG_LEVEL", os.getenv("LOG_LEVEL", "ERROR"))
llm_provider = os.getenv("COGNEE_LLM_PROVIDER", "gemini")
llm_model = os.getenv("COGNEE_LLM_MODEL", "gemini/gemini-2.0-flash")
llm_key = os.getenv("COGNEE_LLM_KEY", "")

embed_provider = os.getenv("COGNEE_EMBED_PROVIDER", "gemini")
embed_model = os.getenv("COGNEE_EMBED_MODEL", "gemini/text-embedding-004")
embed_dimensions = os.getenv("COGNEE_EMBED_DIMENSIONS", "768")
embed_key = os.getenv("COGNEE_EMBED_KEY", llm_key)

os.environ.setdefault("LLM_PROVIDER", llm_provider)
os.environ.setdefault("LLM_MODEL", llm_model)
os.environ.setdefault("LLM_API_KEY", llm_key)

os.environ.setdefault("EMBEDDING_PROVIDER", embed_provider)
os.environ.setdefault("EMBEDDING_MODEL", embed_model)
os.environ.setdefault("EMBEDDING_DIMENSIONS", embed_dimensions)
os.environ.setdefault("EMBEDDING_API_KEY", embed_key)

vector_provider = os.getenv("COGNEE_VECTOR_DB_PROVIDER")
if vector_provider:
    os.environ.setdefault("VECTOR_DB_PROVIDER", vector_provider)

data_dir = os.getenv("COGNEE_DATA_DIR", str(Path.home() / ".null0" / ".cognee"))
data_root = str(Path(data_dir) / "data")
system_root = str(Path(data_dir) / "system")
cache_root = str(Path(data_dir) / "cache")

os.environ.setdefault("DATA_ROOT_DIRECTORY", data_root)
os.environ.setdefault("SYSTEM_ROOT_DIRECTORY", system_root)
os.environ.setdefault("CACHE_ROOT_DIRECTORY", cache_root)
os.environ.setdefault("COGNEE_LOGS_DIR", str(Path(data_dir) / "logs"))

os.environ.setdefault("ENABLE_BACKEND_ACCESS_CONTROL", "false")


async def main():
    """Main async entry point."""
    import cognee

    # Initialize Cognee database (idempotent - only sets up if needed)
    try:
        await cognee.setup()
    except Exception as setup_error:
        # If setup fails, continue anyway - operations will fail gracefully
        pass

    if len(sys.argv) < 2:
        print(json.dumps({"ok": False, "error": "No command specified"}), flush=True)
        sys.exit(1)

    cmd = sys.argv[1]

    try:
        if cmd == "add":
            text = sys.argv[2] if len(sys.argv) > 2 else ""
            if not text:
                print(json.dumps({"ok": False, "error": "No text provided"}), flush=True)
                sys.exit(1)

            await cognee.add(text)
            print(json.dumps({"ok": True}), flush=True)

        elif cmd == "search":
            query = sys.argv[2] if len(sys.argv) > 2 else ""
            if not query:
                print(json.dumps({"ok": False, "error": "No query provided"}), flush=True)
                sys.exit(1)

            from cognee.modules.search.types import SearchType

            search_types = [
                SearchType.CHUNKS,
                SearchType.CHUNKS_LEXICAL,
                SearchType.SUMMARIES,
            ]
            results = None
            last_error = None

            for search_type in search_types:
                try:
                    results = await cognee.search(query, query_type=search_type)
                    if results is not None:
                        break
                except Exception as exc:
                    last_error = exc
                    continue

            if results is None:
                raise last_error or Exception("Cognee search failed")

            formatted = []
            for r in results:
                if hasattr(r, "text"):
                    formatted.append(r.text)
                elif hasattr(r, "content"):
                    formatted.append(r.content)
                elif isinstance(r, dict):
                    formatted.append(r.get("text") or r.get("content") or str(r))
                else:
                    formatted.append(str(r))

            print(json.dumps({"ok": True, "results": formatted}), flush=True)

        elif cmd == "cognify":
            await cognee.cognify()
            print(json.dumps({"ok": True}), flush=True)

        elif cmd == "memify":
            await cognee.memify()
            print(json.dumps({"ok": True}), flush=True)

        elif cmd == "status":
            print(
                json.dumps(
                    {
                        "ok": True,
                        "provider": os.environ.get("LLM_PROVIDER"),
                        "model": os.environ.get("LLM_MODEL"),
                        "embedding_provider": os.environ.get("EMBEDDING_PROVIDER"),
                        "embedding_model": os.environ.get("EMBEDDING_MODEL"),
                        "data_dir": data_dir,
                        "data_root": data_root,
                        "system_root": system_root,
                    }
                ),
                flush=True,
            )

        else:
            print(json.dumps({"ok": False, "error": f"Unknown command: {cmd}"}), flush=True)
            sys.exit(1)

    except Exception as e:
        print(json.dumps({"ok": False, "error": str(e)}), flush=True)
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
`

interface CogneeResponse {
  ok: boolean
  error?: string
  results?: string[]
}

let refreshTimer: NodeJS.Timeout | null = null
let cachedStatus: { available: boolean; checkedAt: number; reason?: string } | null = null

function cacheStatus(available: boolean, reason?: string): void {
  cachedStatus = { available, checkedAt: Date.now(), reason }
}

function isAuthError(message: string): boolean {
  return /API key not valid|API_KEY_INVALID|AuthenticationError|invalid api key|unauthorized|401/i.test(message)
}

async function resolveCogneeKey(): Promise<string> {
  const geminiKey = await getGeminiKey()
  return (
    geminiKey ||
    process.env.COGNEE_LLM_KEY ||
    process.env.COGNEE_EMBED_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.LLM_API_KEY ||
    ''
  )
}

async function isCogneeAllowed(): Promise<{ ok: boolean; reason?: string; key?: string }> {
  const force = process.env.NULL0_COGNEE_FORCE === 'true'

  if (!force) {
    try {
      const config = await readConfig()
      if (config.provider && config.provider !== 'gemini') {
        return { ok: false, reason: `provider:${config.provider}` }
      }
    } catch {
      // If config read fails, continue with key-based checks
    }
  }

  const key = await resolveCogneeKey()
  if (!key) {
    return { ok: false, reason: 'missing_gemini_key' }
  }

  return { ok: true, key }
}

function ensureBridge(): void {
  const null0Dir = join(homedir(), '.null0')
  if (!existsSync(null0Dir)) {
    mkdirSync(null0Dir, { recursive: true })
  }

  if (!existsSync(COGNEE_DATA_DIR)) {
    mkdirSync(COGNEE_DATA_DIR, { recursive: true })
  }

  if (!existsSync(COGNEE_DATA_ROOT)) {
    mkdirSync(COGNEE_DATA_ROOT, { recursive: true })
  }

  if (!existsSync(COGNEE_SYSTEM_ROOT)) {
    mkdirSync(COGNEE_SYSTEM_ROOT, { recursive: true })
  }

  if (!existsSync(COGNEE_CACHE_ROOT)) {
    mkdirSync(COGNEE_CACHE_ROOT, { recursive: true })
  }

  if (!existsSync(COGNEE_LOGS_DIR)) {
    mkdirSync(COGNEE_LOGS_DIR, { recursive: true })
  }

  let needsWrite = true
  if (existsSync(COGNEE_BRIDGE)) {
    try {
      const current = readFileSync(COGNEE_BRIDGE, 'utf-8')
      needsWrite = !current.includes(`null0_cognee_bridge_version: ${COGNEE_BRIDGE_VERSION}`)
    } catch {
      needsWrite = true
    }
  }

  if (needsWrite) {
    writeFileSync(COGNEE_BRIDGE, COGNEE_BRIDGE_CONTENT, { mode: 0o755 })
  }

  try {
    chmodSync(COGNEE_BRIDGE, 0o755)
  } catch {
    // ignore chmod failures
  }
}

async function isCogneeAvailable(): Promise<boolean> {
  if (cachedStatus && Date.now() - cachedStatus.checkedAt < COGNEE_STATUS_TTL_MS) {
    return cachedStatus.available
  }

  const allowed = await isCogneeAllowed()
  if (!allowed.ok) {
    cacheStatus(false, allowed.reason)
    return false
  }

  try {
    const result = await spawnPython(['status'], allowed.key)
    cacheStatus(result.ok)
    return result.ok
  } catch (err) {
    const message = String(err)
    const authFailure = isAuthError(message)
    cacheStatus(false, authFailure ? 'auth_error' : 'status_error')
    if (DEBUG) {
      console.error('Cognee status failed:', {
        message,
        authFailure
      })
    }
    return false
  }
}

async function spawnPython(args: string[], keyOverride?: string): Promise<CogneeResponse> {
  ensureBridge()

  const fallbackKey = keyOverride || await resolveCogneeKey()

  const env: NodeJS.ProcessEnv = {
    ...process.env
  }

  if (!env.COGNEE_LLM_PROVIDER) env.COGNEE_LLM_PROVIDER = 'gemini'
  if (!env.COGNEE_LLM_MODEL) env.COGNEE_LLM_MODEL = 'gemini/gemini-2.0-flash'
  if (!env.COGNEE_LLM_KEY) env.COGNEE_LLM_KEY = fallbackKey
  if (!env.COGNEE_EMBED_PROVIDER) env.COGNEE_EMBED_PROVIDER = 'gemini'
  if (!env.COGNEE_EMBED_MODEL) env.COGNEE_EMBED_MODEL = 'gemini/text-embedding-004'
  if (!env.COGNEE_EMBED_DIMENSIONS) env.COGNEE_EMBED_DIMENSIONS = '768'
  if (!env.COGNEE_EMBED_KEY) env.COGNEE_EMBED_KEY = env.COGNEE_LLM_KEY || ''
  if (!env.COGNEE_DATA_DIR) env.COGNEE_DATA_DIR = COGNEE_DATA_DIR
  if (!env.COGNEE_LOGS_DIR) env.COGNEE_LOGS_DIR = COGNEE_LOGS_DIR
  if (!env.COGNEE_MINIMAL_LOGGING) env.COGNEE_MINIMAL_LOGGING = 'true'
  if (!env.COGNEE_CLI_MODE) env.COGNEE_CLI_MODE = 'true'

  const pythonOverride = env.COGNEE_PYTHON
  const pythonExecutable = selectPythonExecutable(pythonOverride)

  return new Promise((resolve, reject) => {
    const child = spawn(pythonExecutable, [COGNEE_BRIDGE, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env
    })

    let stdout = ''
    let stderr = ''

    child.stdout?.setEncoding('utf-8')
    child.stdout?.on('data', (data: string) => {
      stdout += data
    })

    child.stderr?.setEncoding('utf-8')
    child.stderr?.on('data', (data: string) => {
      stderr += data
    })

    child.on('close', (code) => {
      if (code !== 0) {
        const errorMessage = stderr || `Python exited with code ${code}`
        reject(new Error(errorMessage))
        return
      }

      try {
        const lines = stdout.trim().split('\n')
        const lastLine = lines[lines.length - 1]
        const response = JSON.parse(lastLine) as CogneeResponse
        resolve(response)
      } catch (err) {
        reject(new Error(`Failed to parse Cognee response: ${stdout}`))
      }
    })

    child.on('error', (err) => {
      reject(err)
    })
  })
}

function selectPythonExecutable(override?: string): string {
  if (override) return override

  const candidates = [COGNEE_ALT_VENV, COGNEE_DEFAULT_VENV]
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue
    if (isSupportedVenv(candidate)) return candidate
  }

  return 'python3'
}

function isSupportedVenv(pythonPath: string): boolean {
  try {
    const cfgPath = join(dirname(pythonPath), '..', 'pyvenv.cfg')
    const cfg = readFileSync(cfgPath, 'utf-8')
    const match = cfg.match(/version\\s*=\\s*(\\d+)\\.(\\d+)/i)
    if (!match) return true
    const major = Number(match[1])
    const minor = Number(match[2])
    if (Number.isNaN(major) || Number.isNaN(minor)) return true
    return major === 3 && minor <= 13
  } catch {
    return true
  }
}

export async function cogneeAdd(text: string): Promise<boolean> {
  if (!text.trim()) return false
  if (!(await isCogneeAvailable())) return false

  try {
    const response = await spawnPython(['add', text])
    if (response.ok) {
      scheduleCogneeRefresh()
    }
    return response.ok
  } catch (err) {
    if (DEBUG) {
      console.error('Cognee add failed:', err)
    }
    return false
  }
}

export async function cogneeSearch(query: string): Promise<string[]> {
  if (!query.trim()) return []
  if (!(await isCogneeAvailable())) return []

  try {
    const response = await spawnPython(['search', query])
    return response.ok ? response.results || [] : []
  } catch (err) {
    if (DEBUG) {
      console.error('Cognee search failed:', err)
    }
    return []
  }
}

export async function cogneeCognify(): Promise<boolean> {
  if (!(await isCogneeAvailable())) return false

  try {
    const response = await spawnPython(['cognify'])
    return response.ok
  } catch (err) {
    if (DEBUG) {
      console.error('Cognee cognify failed:', err)
    }
    return false
  }
}

export async function cogneeMemify(): Promise<boolean> {
  if (!(await isCogneeAvailable())) return false

  try {
    const response = await spawnPython(['memify'])
    return response.ok
  } catch (err) {
    if (DEBUG) {
      console.error('Cognee memify failed:', err)
    }
    return false
  }
}

export function scheduleCogneeRefresh(): void {
  if (refreshTimer) return
  refreshTimer = setTimeout(async () => {
    refreshTimer = null
    try {
      await cogneeCognify()
      await cogneeMemify()
    } catch (err) {
      if (DEBUG) {
        console.error('Cognee refresh failed:', err)
      }
    }
  }, COGNEE_REFRESH_DEBOUNCE_MS)
}

export async function cogneeStatus(): Promise<{ available: boolean; error?: string }> {
  if (!existsSync(COGNEE_BRIDGE)) {
    return { available: false, error: 'Cognee bridge script not found' }
  }

  const available = await isCogneeAvailable()
  if (available) return { available: true }
  return { available: false, error: cachedStatus?.reason }
}
