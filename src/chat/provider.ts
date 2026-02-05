import { spawn } from 'child_process'
import Anthropic from '@anthropic-ai/sdk'
import { buildContext } from '../memory/inject.js'
import { buildClaudeEnv, checkCLIInstalled, ensureClaudeLogin, ensureCodexLogin } from '../auth/automated-oauth.js'
import { getClaudeToken, getGeminiKey } from '../auth/keychain.js'
import { readConfig } from '../storage/files.js'

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export async function* sendMessageStream(
  message: string,
  history: ChatMessage[] = [],
  isCloneMode: boolean = false,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const config = await readConfig()

  if (config.provider === 'claude') {
    try {
      yield* sendClaudeCodeStream(message, history, config.model, isCloneMode, signal)
    } catch (error: any) {
      if (signal?.aborted) return
      throw error
    }
    return
  }

  if (config.provider === 'codex') {
    try {
      yield* sendCodexStream(message, history, config.model, isCloneMode, signal)
    } catch (error: any) {
      if (signal?.aborted) return
      throw error
    }
    return
  }

  if (config.provider === 'gemini') {
    try {
      yield* sendGeminiStream(message, history, config.model, isCloneMode, signal)
    } catch (error: any) {
      if (signal?.aborted) return
      throw error
    }
    return
  }

  throw new Error(`Unsupported provider: ${config.provider}`)
}

async function* sendClaudeCodeStream(
  message: string,
  history: ChatMessage[],
  model: string,
  isCloneMode: boolean = false,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  // Get OAuth token
  const oauthToken = await getClaudeToken()
  if (!oauthToken) {
    throw new Error('Claude token not found. Please run: null0 init')
  }

  // Build prompt with context
  const prompt = await buildPrompt(message, history, isCloneMode)
  const resolvedModel = resolveClaudeModel(model)

  // Set up environment with OAuth token
  const env = await buildClaudeEnv()

  // Build CLI arguments
  const args = ['-p', prompt, '--output-format', 'stream-json', '--include-partial-messages', '--verbose']
  if (resolvedModel) {
    args.push('--model', resolvedModel)
  }

  try {
    // Stream from Claude CLI with OAuth token
    yield* runClaudeStreamJson(args, env, signal)
  } catch (error: any) {
    const message = error?.message || ''
    if (/authentication|unauthorized|401|invalid bearer token/i.test(message)) {
      throw new Error('Invalid Claude token. Please run: null0 logout claude && null0 init')
    }
    throw error
  }
}

async function* sendCodexStream(
  message: string,
  history: ChatMessage[],
  model: string,
  isCloneMode: boolean = false,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const DEBUG = process.env.NULL0_DEBUG === 'true'

  const installed = await checkCLIInstalled('codex')
  if (!installed) {
    throw new Error('ERROR [CODEX_NOT_INSTALLED]: Codex CLI not found in PATH. Install from: https://openai.com/codex')
  }

  const authResult = await ensureCodexLogin({ quiet: true })
  if (!authResult.success) {
    throw new Error(`ERROR [CODEX_AUTH_FAILED]: ${authResult.error || 'Authentication failed. Run: codex login'}`)
  }

  const prompt = await buildPrompt(message, history, isCloneMode)
  const args = [
    'exec',
    '--skip-git-repo-check',
    '--sandbox',
    'read-only',
    '--color',
    'never',
    '--json'
  ]
  if (model) {
    args.push('--model', model)
  }
  args.push(prompt)

  if (DEBUG) {
    console.error('[NULL0_DEBUG] Codex command:', 'codex', args.join(' '))
  }

  try {
    yield* runCodexStreamJson(args, signal)
  } catch (error: any) {
    const errorDetail = {
      message: error.message,
      code: error.code,
      stack: error.stack
    }
    throw new Error(`ERROR [CODEX_STREAM_FAILED]: ${JSON.stringify(errorDetail)}`)
  }
}

async function getGeminiKeyOrThrow(): Promise<string> {
  const apiKey = await getGeminiKey()
  const envKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || ''
  if (!apiKey && !envKey) {
    throw new Error('Missing Gemini API key. Run `null0 init` and enter a Gemini API key.')
  }
  return apiKey || envKey
}

async function buildPrompt(message: string, history: ChatMessage[], isCloneMode: boolean = false): Promise<string> {
  const context = await buildContext(message)  // Pass query for Cognee search
  const transcript = history
    .map((entry) => `${entry.role === 'user' ? 'User' : 'Assistant'}: ${entry.content}`)
    .join('\n')

  const formattingRules = [
    'RESPONSE FORMATTING',
    'Responses render in a color-coded terminal. Use standard Markdown and it will be styled automatically:',
    '  # H1       → red, bold   (use for the main topic only)',
    '  ## H2      → orange, bold (use for sections)',
    '  ### H3     → purple, bold (use for subsections)',
    '  **text**   → bold',
    '  *text*     → dimmed',
    '  `code`     → gray (inline code)',
    '  ```lang    → gray block (code blocks — always include the language tag)',
    '  - item     → colored bullet list',
    '  > quote    → gray indented blockquote',
    '  ---        → horizontal divider',
    'Keep formatting purposeful. Avoid over-using headings or bullet points for simple answers.'
  ].join('\n')

  const systemPrompt = isCloneMode
    ? `${context}

${formattingRules}

IMPORTANT: You are now acting AS the user themselves - this is their AI clone/digital twin. Respond to questions AS IF YOU ARE THE USER, using first-person perspective ("I", "my", "me"). Use all the context above (persona, skills, preferences, hobbies, memories) to answer questions the way the user would answer them. Be authentic to their personality, communication style, and preferences. You are not an assistant - you ARE them.`
    : `${context}

${formattingRules}

You are the user's personal AI assistant. Your main objective is to answer the user's requests to the best of your ability. Always use the persona, skills, preferences, hobbies, and memory context above, and maintain continuity with the conversation history. If you need more context, ask concise follow-up questions.`

  return `${systemPrompt}

Conversation so far:
${transcript || '(no prior messages)'}

User: ${message}
Assistant:`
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

async function* sendGeminiStream(
  message: string,
  history: ChatMessage[],
  model: string,
  isCloneMode: boolean = false,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const apiKey = await getGeminiKeyOrThrow()
  const prompt = await buildPrompt(message, history, isCloneMode)
  const resolvedModel = resolveGeminiModel(model)

  yield* streamGeminiResponse(prompt, resolvedModel, apiKey, signal)
}

function attachAbort(
  signal: AbortSignal | undefined,
  onAbort: () => void
): () => void {
  if (!signal) return () => {}
  const handler = () => {
    try {
      onAbort()
    } catch {}
  }
  if (signal.aborted) {
    handler()
    return () => {}
  }
  signal.addEventListener('abort', handler, { once: true })
  return () => signal.removeEventListener('abort', handler)
}

async function* runCommandStream(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv = process.env
): AsyncGenerator<string, void, unknown> {
  const child = spawn(command, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env
  })

  let stderr = ''
  let spawnError: Error | null = null

  child.stdout?.setEncoding('utf-8')
  child.stderr?.setEncoding('utf-8')

  child.stderr?.on('data', (data) => {
    stderr += data.toString()
  })

  child.on('error', (error) => {
    spawnError = error
  })

  if (child.stdout) {
    for await (const chunk of child.stdout) {
      if (chunk) {
        yield chunk.toString()
      }
    }
  }

  const exitCode = await new Promise<number | null>((resolve) => {
    child.on('close', resolve)
  })

  if (spawnError) {
    throw spawnError
  }

  if (exitCode !== 0) {
    const message = stderr.trim() || `${command} exited with code ${exitCode}`
    throw new Error(message)
  }
}

function emitIncrementalText(nextText: string, state: { emitted: string }): string {
  if (!nextText) return ''
  if (nextText.startsWith(state.emitted)) {
    const delta = nextText.slice(state.emitted.length)
    state.emitted = nextText
    return delta
  }
  state.emitted += nextText
  return nextText
}

async function* runClaudeStreamJson(
  args: string[],
  env: NodeJS.ProcessEnv,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const child = spawn('claude', args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env
  })

  let aborted = false
  const detach = attachAbort(signal, () => {
    aborted = true
    try {
      child.kill()
    } catch {}
  })

  let stderr = ''
  let spawnError: Error | null = null
  let buffer = ''
  const state = { emitted: '' }

  child.stdout?.setEncoding('utf-8')
  child.stderr?.setEncoding('utf-8')

  child.stderr?.on('data', (data) => {
    stderr += data.toString()
  })

  child.on('error', (error) => {
    spawnError = error
  })

  if (child.stdout) {
    for await (const chunk of child.stdout) {
      buffer += chunk.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      if (signal?.aborted) {
        break
      }
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        let payload: any
        try {
          payload = JSON.parse(trimmed)
        } catch {
          continue
        }

        const delta = extractClaudeDelta(payload)
        if (delta) {
          const out = emitIncrementalText(delta, state)
          if (out) {
            yield out
          }
          continue
        }

        if (!state.emitted) {
          const fallback = extractClaudeFinal(payload)
          if (fallback) {
            state.emitted = fallback
            yield fallback
          }
        }
      }
    }
  }

  if (signal?.aborted || aborted) {
    detach()
    return
  }

  if (buffer.trim()) {
    try {
      const payload = JSON.parse(buffer.trim())
      const delta = extractClaudeDelta(payload)
      if (delta) {
        const out = emitIncrementalText(delta, state)
        if (out) yield out
      } else if (!state.emitted) {
        const fallback = extractClaudeFinal(payload)
        if (fallback) {
          state.emitted = fallback
          yield fallback
        }
      }
    } catch {}
  }

  if (signal?.aborted || aborted) {
    detach()
    return
  }

  const exitCode = await new Promise<number | null>((resolve) => {
    child.on('close', resolve)
  })

  detach()

  if (signal?.aborted || aborted) {
    return
  }

  if (spawnError) {
    throw spawnError
  }

  if (exitCode !== 0) {
    const message = stderr.trim() || `claude exited with code ${exitCode}`
    throw new Error(message)
  }
}

function extractClaudeDelta(payload: any): string | null {
  if (!payload) return null

  if (payload.type === 'stream_event') {
    const event = payload.event
    if (event?.type === 'content_block_delta') {
      const delta = event?.delta
      if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
        return delta.text
      }
    }
  }

  if (payload.type === 'content_block_delta') {
    const delta = payload.delta
    if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
      return delta.text
    }
  }

  return null
}

function extractClaudeFinal(payload: any): string | null {
  if (!payload) return null
  if (payload.type === 'assistant' && payload.message?.content) {
    const parts = payload.message.content
      .map((part: any) => part?.text ?? '')
      .join('')
      .trim()
    return parts || null
  }
  if (payload.type === 'result' && typeof payload.result === 'string') {
    return payload.result.trim()
  }
  return null
}

async function* runCodexStreamJson(args: string[], signal?: AbortSignal): AsyncGenerator<string, void, unknown> {
  const DEBUG = process.env.NULL0_DEBUG === 'true'

  const child = spawn('codex', args, {
    stdio: ['ignore', 'pipe', 'pipe']
  })

  let aborted = false
  const detach = attachAbort(signal, () => {
    aborted = true
    try {
      child.kill()
    } catch {}
  })

  let stderr = ''
  let spawnError: Error | null = null
  let buffer = ''
  const state = { emitted: '' }

  child.stdout?.setEncoding('utf-8')
  child.stderr?.setEncoding('utf-8')

  child.stderr?.on('data', (data) => {
    const chunk = data.toString()
    stderr += chunk
    if (DEBUG) {
      console.error('[NULL0_DEBUG] Codex stderr:', chunk)
    }
  })

  child.on('error', (error) => {
    spawnError = error
    if (DEBUG) {
      console.error('[NULL0_DEBUG] Codex spawn error:', error)
    }
  })

  if (child.stdout) {
    for await (const chunk of child.stdout) {
      buffer += chunk.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      if (signal?.aborted) {
        break
      }
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue

        let payload: any
        try {
          payload = JSON.parse(trimmed)
          if (DEBUG) {
            console.error('[NULL0_DEBUG] Codex JSON payload:', JSON.stringify(payload, null, 2))
          }
        } catch (parseErr) {
          if (DEBUG) {
            console.error('[NULL0_DEBUG] Codex non-JSON line:', trimmed)
          }
          // If it's not JSON, treat it as plain text
          if (trimmed && !trimmed.startsWith('{')) {
            yield trimmed + '\n'
          }
          continue
        }

        const text = extractCodexText(payload)
        if (text) {
          const delta = emitIncrementalText(text, state)
          if (delta) {
            yield delta
          }
        } else if (DEBUG) {
          console.error('[NULL0_DEBUG] No text extracted from payload')
        }
      }
    }
  }

  if (signal?.aborted || aborted) {
    detach()
    return
  }

  if (buffer.trim()) {
    try {
      const payload = JSON.parse(buffer.trim())
      if (DEBUG) {
        console.error('[NULL0_DEBUG] Codex final buffer payload:', JSON.stringify(payload, null, 2))
      }
      const text = extractCodexText(payload)
      if (text) {
        const delta = emitIncrementalText(text, state)
        if (delta) yield delta
      }
    } catch (parseErr) {
      if (DEBUG) {
        console.error('[NULL0_DEBUG] Failed to parse final buffer:', buffer.trim())
      }
    }
  }

  if (signal?.aborted || aborted) {
    detach()
    return
  }

  const exitCode = await new Promise<number | null>((resolve) => {
    child.on('close', resolve)
  })

  detach()

  if (signal?.aborted || aborted) {
    return
  }

  if (spawnError) {
    const errorDetail = {
      message: spawnError.message,
      code: (spawnError as any).code,
      stderr: stderr.trim()
    }
    throw new Error(`Codex spawn error: ${JSON.stringify(errorDetail)}`)
  }

  if (exitCode !== 0) {
    const errorDetail = {
      exitCode,
      stderr: stderr.trim(),
      command: 'codex',
      args
    }
    throw new Error(`Codex exited with code ${exitCode}: ${JSON.stringify(errorDetail)}`)
  }

  if (!state.emitted && DEBUG) {
    console.error('[NULL0_DEBUG] WARNING: No text was emitted from Codex stream')
  }
}

function extractCodexText(payload: any): string | null {
  if (!payload) return null
  const type = payload.type
  const DEBUG = process.env.NULL0_DEBUG === 'true'

  // Try specific known types first
  if (type === 'item.delta') {
    const delta = payload.delta?.text ?? payload.delta
    return typeof delta === 'string' ? delta : null
  }

  if (type === 'response.output_text.delta') {
    const delta = payload.delta ?? payload.text
    return typeof delta === 'string' ? delta : null
  }

  if (type === 'item.completed') {
    const item = payload.item
    if (!item) return null
    if (item.type === 'agent_message' || item.type === 'assistant_message') {
      return typeof item.text === 'string' ? item.text : null
    }
  }

  if (type === 'message.delta') {
    const delta = payload.delta?.text ?? payload.delta
    return typeof delta === 'string' ? delta : null
  }

  // Additional payload types that might be sent by Codex
  if (type === 'content_block_delta') {
    const delta = payload.delta?.text ?? payload.delta
    return typeof delta === 'string' ? delta : null
  }

  if (type === 'message') {
    const content = payload.content ?? payload.message
    if (typeof content === 'string') return content
    if (Array.isArray(content)) {
      return content.map((c: any) => c?.text ?? '').join('')
    }
  }

  // Generic fallback: look for any .text or .content field
  if (payload.text && typeof payload.text === 'string') {
    if (DEBUG) {
      console.error('[NULL0_DEBUG] Using fallback: payload.text')
    }
    return payload.text
  }

  if (payload.content && typeof payload.content === 'string') {
    if (DEBUG) {
      console.error('[NULL0_DEBUG] Using fallback: payload.content')
    }
    return payload.content
  }

  // Log unknown types in debug mode
  if (DEBUG && type) {
    console.error('[NULL0_DEBUG] Unknown Codex payload type:', type)
  }

  return null
}

async function* streamGeminiResponse(
  prompt: string,
  model: string,
  apiKey: string,
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ]
      }),
      signal
    }
  )

  if (!response.ok || !response.body) {
    const payload = await response.json().catch(() => ({}))
    const errorMessage = payload?.error?.message || 'Gemini request failed'
    throw new Error(errorMessage)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let sseBuffer: string[] = []
  const state = { emitted: '' }

  while (true) {
    if (signal?.aborted) return
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) {
        if (sseBuffer.length > 0) {
          const data = sseBuffer.join('\n')
          sseBuffer = []
          if (data !== '[DONE]') {
            try {
              const payload = JSON.parse(data)
              const text = extractGeminiText(payload)
              if (text) {
                const delta = emitIncrementalText(text, state)
                if (delta) yield delta
              }
            } catch {}
          }
        }
        continue
      }

      if (trimmed.startsWith('data:')) {
        sseBuffer.push(trimmed.replace(/^data:\s?/, ''))
        continue
      }

      if (trimmed.startsWith('{')) {
        try {
          const payload = JSON.parse(trimmed)
          const text = extractGeminiText(payload)
          if (text) {
            const delta = emitIncrementalText(text, state)
            if (delta) yield delta
          }
        } catch {}
      }
    }
  }

  if (buffer.trim()) {
    const trimmed = buffer.trim()
    if (trimmed.startsWith('data:')) {
      sseBuffer.push(trimmed.replace(/^data:\s?/, ''))
    } else if (trimmed.startsWith('{')) {
      try {
        const payload = JSON.parse(trimmed)
        const text = extractGeminiText(payload)
        if (text) {
          const delta = emitIncrementalText(text, state)
          if (delta) yield delta
        }
      } catch {}
    }
  }

  if (sseBuffer.length > 0) {
    const data = sseBuffer.join('\n')
    if (data !== '[DONE]') {
      try {
        const payload = JSON.parse(data)
        const text = extractGeminiText(payload)
        if (text) {
          const delta = emitIncrementalText(text, state)
          if (delta) yield delta
        }
      } catch {}
    }
  }
}

function extractGeminiText(payload: any): string | null {
  if (!payload) return null
  const parts = payload?.candidates?.[0]?.content?.parts ?? []
  if (!Array.isArray(parts)) return null
  const text = parts.map((part: any) => part?.text ?? '').join('')
  return text || null
}
