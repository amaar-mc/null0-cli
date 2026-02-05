import { buildContext } from '../memory/inject.js'
import { addMemory, getMemories, isInProject } from '../memory/memory.js'

export const tools = {
  get_user_context: {
    description: 'Returns full user persona, skills, preferences, and memories. Use this to understand who the user is and provide personalized responses.',
    handler: async () => {
      const context = await buildContext()
      return { context }
    }
  },
  remember: {
    description: 'Adds information to the user\'s knowledge bank. Use this to save important information the user wants to remember.',
    parameters: {
      text: {
        type: 'string',
        description: 'Text to remember (e.g., preferences, facts, project details)'
      },
      isProject: {
        type: 'boolean',
        description: 'Whether this is project-specific (default: false for global)',
        optional: true
      }
    },
    handler: async ({ text, isProject = false }: { text: string; isProject?: boolean }) => {
      // Check if project-specific but not in a project
      if (isProject && !isInProject()) {
        throw new Error('Not in a null0 project. Run this from a directory with .null0/ folder.')
      }
      await addMemory(text, isProject)
      return { success: true, remembered: text, scope: isProject ? 'project' : 'global' }
    }
  },
  get_memories: {
    description: 'Retrieves memories from the knowledge bank',
    parameters: {
      isProject: {
        type: 'boolean',
        description: 'Get project-specific memories (default: false for global)',
        optional: true
      }
    },
    handler: async ({ isProject = false }: { isProject?: boolean } = {}) => {
      const memories = await getMemories(isProject)
      return {
        memories,
        scope: isProject ? 'project' : 'global',
        empty: !memories || memories.trim().length === 0
      }
    }
  }
}

export type ToolName = keyof typeof tools
