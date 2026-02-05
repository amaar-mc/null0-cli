import Anthropic from '@anthropic-ai/sdk'
import { spawn } from 'child_process'
import { writeFileSync, unlinkSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { readConfig } from '../storage/files.js'
import { getCredential } from '../auth/keychain.js'
import { buildClaudeEnv, checkCLIInstalled } from '../auth/automated-oauth.js'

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

async function callAIviaCLI(prompt: string, provider: 'claude' | 'codex'): Promise<string> {
  const installed = await checkCLIInstalled(provider)
  if (!installed) {
    return ''
  }

  try {
    const args = provider === 'claude'
      ? ['-p', prompt, '--output-format', 'text', '--model', 'sonnet']
      : ['exec', '--sandbox', 'read-only', '--color', 'never', prompt]

    let env: NodeJS.ProcessEnv = { ...process.env }
    if (provider === 'claude') {
      env = await buildClaudeEnv()
    }

    const result = await spawnPromise(provider, args, { env, timeout: 15000 })

    if (result.stdout && result.stdout.trim()) {
      return result.stdout.trim()
    }

    return ''
  } catch (error: any) {
    return ''
  }
}

export async function optimizeMemoryForStorage(text: string): Promise<string> {
  const config = await readConfig()

  const prompt = `Make this text shorter while keeping its meaning:\n\n"${text}"\n\nShorter version (one line, no explanation):`

  try {
    if (config.provider === 'claude' || config.provider === 'codex') {
      const result = await callAIviaCLI(prompt, config.provider)
      if (result) {
        return result
      }
    }

    if (config.provider === 'claude') {
      const apiKey = await getCredential('claude', 'api-key')
      if (apiKey) {
        const client = new Anthropic({ apiKey })
        const response = await client.messages.create({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 500,
          messages: [{
            role: 'user',
            content: prompt
          }]
        })
        const content = response.content[0]
        if (content.type === 'text') {
          return content.text.trim()
        }
      }
    }

    return text
  } catch {
    return text
  }
}

export async function findSemanticMatches(
  searchText: string,
  fileContents: string[]
): Promise<{ fileIndex: number; linesToRemove: number[] }[]> {
  const config = await readConfig()

  const exactMatchFallback = () => (
    fileContents.map((content, fileIndex) => {
      const lines = content.split('\n')
      const linesToRemove: number[] = []
      lines.forEach((line, lineIndex) => {
        if (line.toLowerCase().includes(searchText.toLowerCase())) {
          linesToRemove.push(lineIndex)
        }
      })
      return { fileIndex, linesToRemove }
    }).filter(result => result.linesToRemove.length > 0)
  )

  if (config.provider !== 'claude') {
    return exactMatchFallback()
  }

  try {
    const apiKey = await getCredential('claude', 'api-key')
    if (!apiKey) {
      return exactMatchFallback()
    }

    const client = new Anthropic({ apiKey })

    const filesText = fileContents.map((content, idx) =>
      `FILE ${idx}:\n${content}`
    ).join('\n\n')

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1000,
      messages: [{
        role: 'user',
        content: `I want to forget/remove: "${searchText}"

Find all semantically related content in these files. Return ONLY a JSON array of objects with format:
[{"fileIndex": 0, "linesToRemove": [1, 5, 10]}]

Return empty array [] if nothing matches.

Files:
${filesText}`
      }]
    })

    const content = response.content[0]
    if (content.type === 'text') {
      const jsonMatch = content.text.match(/\[[\s\S]*\]/)
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0])
      }
    }

    return []
  } catch {
    return exactMatchFallback()
  }
}

export async function categorizeMemory(text: string): Promise<'persona' | 'skills' | 'preferences' | 'hobbies' | 'memory'> {
  const config = await readConfig()

  const prompt = `Categorize this user input into ONE category:

"${text}"

Categories:
- persona: Who they are (name, role, background, identity)
- skills: Technical skills, tools they use, what they know
- preferences: How they like things done (communication style, code style, emojis, etc)
- hobbies: Interests, what they enjoy, free time activities
- memory: General facts, memories, information (default)

Return ONLY the category name, nothing else.`

  try {
    if (config.provider === 'claude' || config.provider === 'codex') {
      const result = await callAIviaCLI(prompt, config.provider)
      if (result) {
        const category = result.trim().toLowerCase()
        if (category === 'persona' || category === 'skills' || category === 'preferences' || category === 'hobbies') {
          return category
        }
      }
    }

    if (config.provider === 'claude') {
      const apiKey = await getCredential('claude', 'api-key')
      if (apiKey) {
        const client = new Anthropic({ apiKey })
        const response = await client.messages.create({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 50,
          messages: [{
            role: 'user',
            content: prompt
          }]
        })
        const content = response.content[0]
        if (content.type === 'text') {
          const category = content.text.trim().toLowerCase()
          if (category === 'persona' || category === 'skills' || category === 'preferences' || category === 'hobbies') {
            return category
          }
        }
      }
    }

    return 'memory'
  } catch {
    return 'memory'
  }
}

export async function curateProjectContext(
  projectGoal: string,
  globalContext: {
    persona: string
    skills: string
    preferences: string
    hobbies: string
    memories: string
  }
): Promise<string> {
  const config = await readConfig()

  const apiKey = await getCredential('claude', 'api-key')

  if (config.provider !== 'claude' || !apiKey) {
    return `# Project Context

**Goal:** ${projectGoal}

> Note: AI-powered context curation requires an Anthropic API key. Showing all global context instead.

${globalContext.persona}

${globalContext.skills}

${globalContext.preferences}

${globalContext.hobbies}

${globalContext.memories}
`
  }

  try {

    const client = new Anthropic({ apiKey })

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: `Create optimized project context for this goal: "${projectGoal}"

Extract ONLY the relevant information from the user's global context below. Be selective - only include what's directly relevant to the project goal.

Global Context:
${globalContext.persona}

${globalContext.skills}

${globalContext.preferences}

${globalContext.hobbies}

${globalContext.memories}

Return a markdown document with the curated project context.`
      }]
    })

    const content = response.content[0]
    if (content.type === 'text') {
      return content.text.trim()
    }

    return '# Project Context\n\nNo context generated.'
  } catch {
    return '# Project Context\n\nError generating context.'
  }
}
