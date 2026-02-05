import { mkdir, readFile, writeFile } from 'fs/promises'
import { existsSync } from 'fs'
import {
  getNull0Dir,
  getConfigPath,
  getKnowledgeDir,
  getImportsDir,
  getPersonaPath,
  getSkillsPath,
  getPreferencesPath,
  getGlobalKnowledgePath,
  getRemindersPath,
  getChatsDir
} from './paths.js'
import { setSecurePermissions } from './security.js'

export interface Config {
  version: string
  provider: 'claude' | 'codex' | 'gemini'
  model: string
  theme?: string
  activeProjectId?: string
  daemon: {
    enabled: boolean
    reminderCheckInterval: number
  }
  context: {
    maxTokens: number
    includeSkills: boolean
    includePreferences: boolean
    includeKnowledge: boolean
  }
}

const defaultConfig: Config = {
  version: '1.0.0',
  provider: 'claude',
  model: 'claude-sonnet-4',
  theme: 'dark',
  activeProjectId: undefined,
  daemon: {
    enabled: true,
    reminderCheckInterval: 60000
  },
  context: {
    maxTokens: 2000,
    includeSkills: true,
    includePreferences: true,
    includeKnowledge: true
  }
}

export async function ensureNull0Dir(): Promise<void> {
  const dirs = [getNull0Dir(), getKnowledgeDir(), getImportsDir(), getChatsDir()]
  for (const dir of dirs) {
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }
  }
}

export async function readConfig(): Promise<Config> {
  try {
    const content = await readFile(getConfigPath(), 'utf-8')
    const parsed = JSON.parse(content) as Config
    return {
      ...defaultConfig,
      ...parsed,
      context: { ...defaultConfig.context, ...(parsed.context ?? {}) }
    }
  } catch {
    return defaultConfig
  }
}

export async function writeConfig(config: Config): Promise<void> {
  await ensureNull0Dir()
  const configPath = getConfigPath()
  await writeFile(configPath, JSON.stringify(config, null, 2))
  await setSecurePermissions(configPath)
}

export async function readMarkdownFile(path: string): Promise<string> {
  try {
    return await readFile(path, 'utf-8')
  } catch {
    return ''
  }
}

export async function writeMarkdownFile(path: string, content: string): Promise<void> {
  await ensureNull0Dir()
  await writeFile(path, content)
  await setSecurePermissions(path)
}
