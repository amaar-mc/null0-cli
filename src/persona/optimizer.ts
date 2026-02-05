import { spawn } from 'child_process'
import { readConfig } from '../storage/files.js'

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
import { buildClaudeEnv, checkCLIInstalled, ensureClaudeLogin, ensureCodexLogin } from '../auth/automated-oauth.js'
import { getGeminiKey } from '../auth/keychain.js'

export type ProfileKind = 'persona' | 'skills' | 'preferences' | 'hobbies'
type ProfileMode = 'set' | 'append'

const TITLE_BY_KIND: Record<ProfileKind, string> = {
  persona: 'Persona',
  skills: 'Skills',
  preferences: 'Preferences',
  hobbies: 'Hobbies'
}

function resolveClaudeModel(model?: string): string | null {
  if (!model) return null
  if (model.includes('sonnet')) return 'sonnet'
  if (model.includes('opus')) return 'opus'
  if (model.includes('haiku')) return 'haiku'
  return model
}

function resolveGeminiModel(model?: string): string {
  if (!model) return 'gemini-2.0-flash'
  return model
}

function sanitizeMarkdown(text: string): string {
  let result = text.trim()
  if (result.startsWith('```')) {
    result = result.replace(/^```[a-zA-Z]*\n?/, '')
    result = result.replace(/```$/, '').trim()
  }
  return result.trim()
}

function buildProfilePrompt(
  kind: ProfileKind,
  mode: ProfileMode,
  existing: string,
  input: string
): string {
  const title = TITLE_BY_KIND[kind]

  if (mode === 'set') {
    return `You are a profile editor for an AI assistant.
Create a concise, well-structured Markdown document for the user's ${kind}.

Requirements:
- Output only Markdown (no code fences, no explanations).
- Use a clear top-level heading (use "# ${title}" if none is provided in the input).
- Prefer short bullet lists and compact sections.
- Remove redundancy and keep only durable, useful facts.

User input:
<<<
${input}
>>>`
  }

  return `You are a profile editor for an AI assistant.
Update the existing ${kind} Markdown by incorporating the new information.

Requirements:
- Output only Markdown (no code fences, no explanations).
- Preserve the existing structure and top-level heading when present.
- Merge, deduplicate, and keep the result concise.
- Keep only durable, useful facts.

Existing document:
<<<
${existing}
>>>

New information:
<<<
${input}
>>>`
}

async function runClaude(prompt: string, model?: string): Promise<string> {
  const installed = await checkCLIInstalled('claude')
  if (!installed) {
    throw new Error('Claude Code CLI not installed. Install from: https://claude.ai/download')
  }

  const authResult = await ensureClaudeLogin({ quiet: true, verify: true })
  if (!authResult.success) {
    throw new Error(authResult.error || 'Claude authentication failed')
  }

  const args = ['-p', prompt, '--output-format', 'text']
  const resolvedModel = resolveClaudeModel(model)
  if (resolvedModel) {
    args.push('--model', resolvedModel)
  }

  const env = await buildClaudeEnv()
  let stdout: string
  try {
    const result = await spawnPromise('claude', args, { env, timeout: 20000 })
    stdout = result.stdout
  } catch (error: any) {
    const message = (error.stderr || '').toString().trim() || 'Claude profile generation failed'
    throw new Error(message)
  }

  const output = sanitizeMarkdown(stdout)
  if (!output) {
    throw new Error('Claude returned empty content')
  }

  return output
}

async function runCodex(prompt: string, model?: string): Promise<string> {
  const installed = await checkCLIInstalled('codex')
  if (!installed) {
    throw new Error('Codex CLI not installed. Install from: https://openai.com/codex')
  }

  const authResult = await ensureCodexLogin({ quiet: true })
  if (!authResult.success) {
    throw new Error(authResult.error || 'Codex authentication failed')
  }

  const args = ['exec', '--sandbox', 'read-only', '--color', 'never']
  if (model) {
    args.push('--model', model)
  }
  args.push(prompt)

  let stdout: string
  try {
    const result = await spawnPromise('codex', args, { timeout: 20000 })
    stdout = result.stdout
  } catch (error: any) {
    const message = (error.stderr || '').toString().trim() || 'Codex profile generation failed'
    throw new Error(message)
  }

  const output = sanitizeMarkdown(stdout)
  if (!output) {
    throw new Error('Codex returned empty content')
  }

  return output
}

async function runGemini(prompt: string, model?: string): Promise<string> {
  const apiKey = await getGeminiKey()
  if (!apiKey) {
    throw new Error('Missing Gemini API key. Run `null0 init` and enter a Gemini API key.')
  }

  const resolvedModel = resolveGeminiModel(model)
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${resolvedModel}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ]
      })
    }
  )

  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const errorMessage = payload?.error?.message || 'Gemini request failed'
    throw new Error(errorMessage)
  }

  const parts = payload?.candidates?.[0]?.content?.parts ?? []
  const text = parts.map((part: any) => part?.text ?? '').join('').trim()
  const output = sanitizeMarkdown(text)
  if (!output) {
    throw new Error('Gemini returned empty content')
  }

  return output
}

export async function optimizeProfileMarkdown(
  kind: ProfileKind,
  mode: ProfileMode,
  input: string,
  existing: string
): Promise<string> {
  const config = await readConfig()
  const prompt = buildProfilePrompt(kind, mode, existing, input)

  if (config.provider === 'claude') {
    return runClaude(prompt, config.model)
  }

  if (config.provider === 'codex') {
    return runCodex(prompt, config.model)
  }

  if (config.provider === 'gemini') {
    return runGemini(prompt, config.model)
  }

  throw new Error(`Unsupported provider: ${config.provider}`)
}
