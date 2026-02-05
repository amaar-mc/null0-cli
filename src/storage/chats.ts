import { existsSync } from 'fs'
import { mkdir, readdir, readFile, writeFile, stat } from 'fs/promises'
import { join } from 'path'
import { getChatsDir, getProjectChatsDir } from './paths.js'

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

export interface ChatSession {
  id: string
  createdAt: string
  updatedAt: string
  provider: string
  model: string
  projectId?: string
  projectName?: string
  projectRoot?: string
  messages: ChatMessage[]
}

export interface ChatSummary {
  id: string
  createdAt: string
  updatedAt: string
  provider: string
  model: string
  preview: string
}

function resolveChatsDir(projectRoot?: string): string {
  return projectRoot ? getProjectChatsDir(projectRoot) : getChatsDir()
}

async function ensureChatsDir(projectRoot?: string): Promise<void> {
  const dir = resolveChatsDir(projectRoot)
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
  }
}

export async function saveChatSession(session: ChatSession, projectRoot?: string): Promise<void> {
  await ensureChatsDir(projectRoot)
  const path = join(resolveChatsDir(projectRoot), `${session.id}.json`)
  await writeFile(path, JSON.stringify(session, null, 2))
}

export async function listChatSummaries(limit: number = 5, projectRoot?: string): Promise<ChatSummary[]> {
  try {
    const dir = resolveChatsDir(projectRoot)
    const files = await readdir(dir)
    const jsonFiles = files.filter(file => file.endsWith('.json'))

    // Get file stats and sort by modification time BEFORE parsing
    const fileStats = await Promise.all(
      jsonFiles.map(async (file) => {
        const filePath = join(dir, file)
        const stats = await stat(filePath)
        return { file, mtime: stats.mtime.getTime() }
      })
    )

    // Sort by modification time and take only the top N files
    const recentFiles = fileStats
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, limit)
      .map(f => f.file)

    // Only parse the recent files (not ALL files!)
    const sessions = await Promise.all(
      recentFiles.map(async (file) => {
        const content = await readFile(join(dir, file), 'utf-8')
        const session = JSON.parse(content) as ChatSession
        const previewMessage = session.messages.find(m => m.role === 'user')?.content || 'New chat'
        return {
          id: session.id,
          createdAt: session.createdAt,
          updatedAt: session.updatedAt,
          provider: session.provider,
          model: session.model,
          preview: previewMessage
        }
      })
    )

    return sessions
  } catch {
    return []
  }
}

export async function readChatSession(id: string, projectRoot?: string): Promise<ChatSession | null> {
  try {
    const content = await readFile(join(resolveChatsDir(projectRoot), `${id}.json`), 'utf-8')
    return JSON.parse(content) as ChatSession
  } catch {
    return null
  }
}
