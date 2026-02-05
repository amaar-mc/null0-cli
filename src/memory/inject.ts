import { readMarkdownFile, readConfig } from '../storage/files.js'
import { getPersonaPath, getSkillsPath, getPreferencesPath, getGlobalKnowledgePath, getHobbiesPath, getProjectContextPath, getProjectMemoryPath, getTonePath, getSafeguardsPath, getDecisionsPath } from '../storage/paths.js'
import { getActiveProject } from '../storage/projects.js'
import { getMemories, isInProject } from './memory.js'

export interface ContextSource {
  label: string
  path: string
  loaded: boolean
  chars: number
}

export interface ContextSnapshot {
  context: string
  sources: ContextSource[]
  tokenEstimate: number
  maxTokens: number | null
  provider: string
  model: string
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

export function getModelContextWindow(model: string): number | null {
  const normalized = model.trim()
  const windows: Record<string, number> = {
    'gpt-5.2': 400000,
    'gpt-5.2-codex': 400000,
    'gpt-5.2-pro': 400000,
    'gpt-5.1': 400000,
    'gpt-5.1-codex': 400000,
    'gpt-5.1-codex-mini': 400000,
    'gpt-5.1-codex-max': 400000,
    'gpt-5-codex': 400000,
    'gpt-5': 400000
  }

  return windows[normalized] ?? null
}

export async function getContextSnapshot(): Promise<ContextSnapshot> {
  const config = await readConfig()
  const persona = await readMarkdownFile(getPersonaPath())
  const skills = await readMarkdownFile(getSkillsPath())
  const preferences = await readMarkdownFile(getPreferencesPath())
  const hobbies = await readMarkdownFile(getHobbiesPath())
  const globalMemories = await getMemories(false)
  const tone = await readMarkdownFile(getTonePath())
  const safeguards = await readMarkdownFile(getSafeguardsPath())
  const decisions = await readMarkdownFile(getDecisionsPath())
  const activeProject = await getActiveProject()

  const sources: ContextSource[] = [
    {
      label: 'persona.md',
      path: getPersonaPath(),
      loaded: Boolean(persona.trim()),
      chars: persona.length
    },
    {
      label: 'skills.md',
      path: getSkillsPath(),
      loaded: Boolean(skills.trim()),
      chars: skills.length
    },
    {
      label: 'preferences.md',
      path: getPreferencesPath(),
      loaded: Boolean(preferences.trim()),
      chars: preferences.length
    },
    {
      label: 'hobbies.md',
      path: getHobbiesPath(),
      loaded: Boolean(hobbies.trim()),
      chars: hobbies.length
    },
    {
      label: 'tone.md',
      path: getTonePath(),
      loaded: Boolean(tone.trim()),
      chars: tone.length
    },
    {
      label: 'safeguards.md',
      path: getSafeguardsPath(),
      loaded: Boolean(safeguards.trim()),
      chars: safeguards.length
    },
    {
      label: 'decisions.md',
      path: getDecisionsPath(),
      loaded: Boolean(decisions.trim()),
      chars: decisions.length
    },
    {
      label: 'memory/global.md',
      path: getGlobalKnowledgePath(),
      loaded: Boolean(globalMemories.trim()),
      chars: globalMemories.length
    }
  ]

  let projectMemories = ''
  let projectContext = ''
  if (activeProject && isInProject(activeProject.rootDir)) {
    projectMemories = await getMemories(true, activeProject.rootDir)
    projectContext = await readMarkdownFile(getProjectContextPath(activeProject.rootDir))
    sources.push({
      label: 'memory/project.md',
      path: getProjectMemoryPath(activeProject.rootDir),
      loaded: Boolean(projectMemories.trim()),
      chars: projectMemories.length
    })
    sources.push({
      label: 'project/context.md',
      path: getProjectContextPath(activeProject.rootDir),
      loaded: Boolean(projectContext.trim()),
      chars: projectContext.length
    })
  }

  let context = `<user_context>
# About Me
${persona || 'No persona configured yet. Run `null0 init` to set up.'}

# Technical Skills
${skills || 'No skills configured yet.'}

# Preferences
${preferences || 'No preferences configured yet.'}

# Hobbies
${hobbies || 'No hobbies configured yet.'}

# Writing Style & Tone
${tone || 'No tone analysis yet. Use /train to analyze writing style.'}

# Safeguards & Boundaries
${safeguards || 'No safeguards configured yet. Use /safeguards to add boundaries.'}

# Decision-Making Patterns
${decisions || 'No decision training yet. Use /train to train decision-making.'}

# Global Memory
${globalMemories || 'No memories yet. Use `null0 remember` or /remember to add memories.'}
`

  if (activeProject) {
    context += `\n# Project\nName: ${activeProject.name}\nGoal: ${activeProject.goal}\nRoot: ${activeProject.rootDir}\n`
    if (projectContext) {
      context += `\n# Project Context\n${projectContext}\n`
    }
    if (projectMemories) {
      context += `\n# Project Memory\n${projectMemories}\n`
    }
  }

  context += `\n# Configuration
Provider: ${config.provider}
Model: ${config.model}

</user_context>`

  return {
    context,
    sources,
    tokenEstimate: estimateTokens(context),
    maxTokens: getModelContextWindow(config.model),
    provider: config.provider,
    model: config.model
  }
}

export async function buildContext(query?: string): Promise<string> {
  const snapshot = await getContextSnapshot()
  let context = snapshot.context

  // If a query is provided, search Cognee for relevant memories and prepend them
  if (query) {
    const { cogneeSearch } = await import('./cognee.js')
    const rawMemories = await cogneeSearch(query)
    const uniqueMemories = Array.from(
      new Set(rawMemories.map(m => m.trim()).filter(Boolean))
    ).slice(0, 8)

    const truncate = (value: string, max = 400) =>
      value.length > max ? `${value.slice(0, max).trim()}…` : value

    if (uniqueMemories.length > 0) {
      const memoriesSection = `\n# Relevant Memories (from Cognee)\n${uniqueMemories.map(m => `- ${truncate(m)}`).join('\n')}\n`
      // Insert after opening tag
      context = context.replace('<user_context>', `<user_context>${memoriesSection}`)
    }
  }

  return context
}

export async function copyToClipboard(text: string): Promise<void> {
  const { default: clipboardy } = await import('clipboardy')
  await clipboardy.write(text)
}
