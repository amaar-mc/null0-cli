import React, { useState } from 'react'
import { Box, Text, useInput, useFocus } from 'ink'
import TextInput from 'ink-text-input'
import { theme } from '../theme.js'
import { addProject, findProjectByName, type Project } from '../../storage/projects.js'
import { randomUUID } from 'crypto'
import { resolve } from 'path'
import { mkdir, writeFile } from 'fs/promises'
import { curateProjectContext } from '../../memory/ai-context.js'
import { readMarkdownFile } from '../../storage/files.js'
import { getPersonaPath, getSkillsPath, getPreferencesPath, getHobbiesPath, getGlobalKnowledgePath } from '../../storage/paths.js'

interface ProjectWizardProps {
  onComplete: (project: Project) => void
  onCancel: () => void
}

type Field = 'name' | 'goal'

export function ProjectWizard({ onComplete, onCancel }: ProjectWizardProps) {
  const [activeField, setActiveField] = useState<Field>('name')
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [error, setError] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  const { isFocused } = useFocus({ autoFocus: true })

  useInput((input, key) => {
    if (isCreating || !isFocused) return

    if (key.escape) {
      onCancel()
      return
    }

    if (key.upArrow) {
      setActiveField('name')
      return
    }

    if (key.downArrow || key.tab) {
      setActiveField(activeField === 'name' ? 'goal' : 'name')
      return
    }
  }, { isActive: !isCreating })

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Project name is required')
      return
    }

    setError('')
    setIsCreating(true)

    try {
      const existing = await findProjectByName(name.trim())
      if (existing) {
        setError(`Project "${name.trim()}" already exists`)
        setIsCreating(false)
        return
      }

      const rootDir = process.cwd()
      const now = new Date().toISOString()

      const project: Project = {
        id: randomUUID(),
        name: name.trim(),
        goal: goal.trim() || 'No goal provided.',
        rootDir,
        createdAt: now,
        updatedAt: now
      }

      await addProject(project)

      // Create project directory and files
      const projectDir = resolve(rootDir, '.null0')
      await mkdir(resolve(projectDir, 'chats'), { recursive: true })
      const projectContextPath = resolve(projectDir, 'project.md')

      // Generate AI-curated context
      const persona = await readMarkdownFile(getPersonaPath())
      const skills = await readMarkdownFile(getSkillsPath())
      const preferences = await readMarkdownFile(getPreferencesPath())
      const hobbies = await readMarkdownFile(getHobbiesPath())
      const memories = await readMarkdownFile(getGlobalKnowledgePath())

      const curatedContext = await curateProjectContext(project.goal, {
        persona,
        skills,
        preferences,
        hobbies,
        memories
      })

      await writeFile(projectContextPath, curatedContext)

      onComplete(project)
    } catch (err: any) {
      setError(err.message || 'Failed to create project')
      setIsCreating(false)
    }
  }

  return (
    <Box flexDirection="column" paddingX={2} paddingY={1}>
      <Text bold color={theme.primary}>Create New Project</Text>
      <Text color={theme.secondary}>Navigate: ↑/↓ or Tab • Submit: Enter • Cancel: Esc</Text>
      <Box marginTop={1} marginBottom={1}>
        <Text color={theme.border}>{'─'.repeat(60)}</Text>
      </Box>

      <Box flexDirection="column" marginBottom={1}>
        <Text color={theme.primary}>Project Name</Text>
        <Text>
          <TextInput
            value={name}
            onChange={setName}
            onSubmit={() => setActiveField('goal')}
            focus={activeField === 'name'}
            placeholder="e.g., My Summer Program"
          />
        </Text>
      </Box>

      <Box flexDirection="column" marginBottom={1}>
        <Text color={theme.primary}>Project Goal</Text>
        <Text>
          <TextInput
            value={goal}
            onChange={setGoal}
            onSubmit={handleSubmit}
            focus={activeField === 'goal'}
            placeholder="What are you trying to achieve?"
          />
        </Text>
      </Box>

      <Box marginTop={1}>
        <Text color={theme.secondary}>
          Creating in: <Text color={theme.primary}>{process.cwd()}</Text>
        </Text>
      </Box>

      {error && (
        <Box marginTop={1}>
          <Text color={theme.error}>✗ {error}</Text>
        </Box>
      )}

      {isCreating && (
        <Box marginTop={1}>
          <Text color={theme.success}>Creating project and generating AI-curated context...</Text>
        </Box>
      )}
    </Box>
  )
}
