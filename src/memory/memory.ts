import { existsSync } from 'fs'
import { readMarkdownFile, writeMarkdownFile } from '../storage/files.js'
import { appendAuditEntry } from '../storage/audit.js'
import { getGlobalKnowledgePath, getProjectDir, getProjectMemoryPath } from '../storage/paths.js'
import { trackMemoryActivity } from '../storage/activity.js'
import { optimizeMemoryForStorage, findSemanticMatches, categorizeMemory } from './ai-context.js'
import { getPersonaPath, getSkillsPath, getPreferencesPath, getHobbiesPath } from '../storage/paths.js'

export function isInProject(projectRoot?: string): boolean {
  const root = projectRoot ?? process.cwd()
  return existsSync(getProjectDir(root))
}

export function getProjectMemoryFile(projectRoot?: string): string {
  const root = projectRoot ?? process.cwd()
  return getProjectMemoryPath(root)
}

function formatMemoryEntry(text: string): string {
  const date = new Date().toISOString().split('T')[0]
  return `- ${text} (added ${date})`
}

export async function addMemory(text: string, isProject: boolean = false, projectRoot?: string): Promise<void> {
  const optimizedText = await optimizeMemoryForStorage(text)

  import('./cognee.js').then(({ cogneeAdd }) => {
    cogneeAdd(optimizedText).catch(() => {})
  }).catch(() => {})

  if (isProject) {
    const filePath = getProjectMemoryFile(projectRoot)
    const existing = await readMarkdownFile(filePath)
    const header = '## Project Memory\n\n'
    const entry = formatMemoryEntry(optimizedText)

    if (!existing) {
      await writeMarkdownFile(filePath, header + entry + '\n')
    } else {
      await writeMarkdownFile(filePath, existing + entry + '\n')
    }

    await appendAuditEntry({
      timestamp: new Date().toISOString(),
      action: 'remember',
      target: 'memory/project',
      detail: optimizedText
    })

    await trackMemoryActivity()
    return
  }

  const category = await categorizeMemory(text)

  const filePathMap = {
    persona: getPersonaPath(),
    skills: getSkillsPath(),
    preferences: getPreferencesPath(),
    hobbies: getHobbiesPath(),
    memory: getGlobalKnowledgePath()
  }

  const filePath = filePathMap[category]
  const existing = await readMarkdownFile(filePath)
  const entry = formatMemoryEntry(optimizedText)

  if (!existing) {
    const headers = {
      persona: '# About Me\n\n',
      skills: '# Technical Skills\n\n',
      preferences: '# Preferences\n\n',
      hobbies: '# Hobbies & Interests\n\n',
      memory: '## Global Knowledge\n\n'
    }
    await writeMarkdownFile(filePath, headers[category] + entry + '\n')
  } else {
    await writeMarkdownFile(filePath, existing + entry + '\n')
  }

  await appendAuditEntry({
    timestamp: new Date().toISOString(),
    action: 'remember',
    target: `${category}`,
    detail: optimizedText
  })

  await trackMemoryActivity()
}

export async function removeMemory(searchText: string, isProject: boolean = false, projectRoot?: string): Promise<boolean> {
  const filePaths: string[] = []
  if (isProject) {
    filePaths.push(getProjectMemoryFile(projectRoot))
  } else {
    filePaths.push(
      getGlobalKnowledgePath(),
      getPersonaPath(),
      getSkillsPath(),
      getPreferencesPath(),
      getHobbiesPath()
    )
  }

  const fileContents = await Promise.all(
    filePaths.map(path => readMarkdownFile(path))
  )

  const matches = await findSemanticMatches(searchText, fileContents)
  if (matches.length === 0) return false

  let removedAny = false
  for (const match of matches) {
    const filePath = filePaths[match.fileIndex]
    const content = fileContents[match.fileIndex]
    const lines = content.split('\n')

    const sortedLines = [...match.linesToRemove].sort((a, b) => b - a)
    for (const lineIndex of sortedLines) {
      if (lineIndex >= 0 && lineIndex < lines.length) {
        lines.splice(lineIndex, 1)
        removedAny = true
      }
    }

    await writeMarkdownFile(filePath, lines.join('\n'))
  }

  if (removedAny) {
    await appendAuditEntry({
      timestamp: new Date().toISOString(),
      action: 'forget',
      target: isProject ? 'memory/project' : 'memory/global',
      detail: searchText
    })
  }

  return removedAny
}

export async function getMemories(isProject: boolean = false, projectRoot?: string): Promise<string> {
  const filePath = isProject ? getProjectMemoryFile(projectRoot) : getGlobalKnowledgePath()
  return await readMarkdownFile(filePath)
}
