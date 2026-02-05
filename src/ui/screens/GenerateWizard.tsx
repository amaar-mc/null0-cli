import React, { useState } from 'react'
import { Box, Text, useInput, useFocus } from 'ink'
import TextInput from 'ink-text-input'
import { theme } from '../theme.js'
import { curateProjectContext } from '../../memory/ai-context.js'
import { readMarkdownFile, writeMarkdownFile } from '../../storage/files.js'
import { getPersonaPath, getSkillsPath, getPreferencesPath, getHobbiesPath, getGlobalKnowledgePath, getProjectContextPath } from '../../storage/paths.js'
import { resolve } from 'path'
import { mkdir } from 'fs/promises'
import { existsSync } from 'fs'

interface GenerateWizardProps {
  onComplete: (contextPath: string) => void
  onCancel: () => void
  projectRoot?: string
}

type Field = 'purpose'

export function GenerateWizard({ onComplete, onCancel, projectRoot }: GenerateWizardProps) {
  const [activeField, setActiveField] = useState<Field>('purpose')
  const [purpose, setPurpose] = useState('')
  const [error, setError] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)

  const { isFocused } = useFocus({ autoFocus: true })

  useInput((input, key) => {
    if (isGenerating || !isFocused) return

    if (key.escape) {
      onCancel()
      return
    }
  }, { isActive: !isGenerating })

  const handleSubmit = async () => {
    if (!purpose.trim()) {
      setError('Purpose/goal is required')
      return
    }

    setError('')
    setIsGenerating(true)

    try {
      // Read all global context
      const persona = await readMarkdownFile(getPersonaPath())
      const skills = await readMarkdownFile(getSkillsPath())
      const preferences = await readMarkdownFile(getPreferencesPath())
      const hobbies = await readMarkdownFile(getHobbiesPath())
      const memories = await readMarkdownFile(getGlobalKnowledgePath())

      // If in a project, read existing context and append
      let existingContext = ''
      let contextPath = ''

      if (projectRoot) {
        // Project mode: append to project.md
        const projectDir = resolve(projectRoot, '.null0')
        if (!existsSync(projectDir)) {
          await mkdir(projectDir, { recursive: true })
        }
        contextPath = getProjectContextPath(projectRoot)
        try {
          existingContext = await readMarkdownFile(contextPath)
        } catch {
          // File doesn't exist yet
        }
      } else {
        // Global mode: create context.md in ~/.null0/
        contextPath = resolve(getPersonaPath(), '..', 'context.md')
        try {
          existingContext = await readMarkdownFile(contextPath)
        } catch {
          // File doesn't exist yet
        }
      }

      // Generate AI-curated context based on purpose
      const curatedContext = await curateProjectContext(purpose.trim(), {
        persona,
        skills,
        preferences,
        hobbies,
        memories
      })

      // Combine existing and new context
      const newContext = existingContext
        ? `${existingContext}\n\n---\n\n${curatedContext}`
        : curatedContext

      await writeMarkdownFile(contextPath, newContext)

      onComplete(contextPath)
    } catch (err: any) {
      setError(err.message || 'Failed to generate context')
      setIsGenerating(false)
    }
  }

  return (
    <Box flexDirection="column" paddingX={2} paddingY={1}>
      <Text bold color={theme.primary}>Generate Additional Context</Text>
      <Text color={theme.secondary}>
        {projectRoot ? 'Adding context to current project' : 'Creating global context file'}
      </Text>
      <Text color={theme.secondary}>Submit: Enter • Cancel: Esc</Text>
      <Box marginTop={1} marginBottom={1}>
        <Text color={theme.border}>{'─'.repeat(60)}</Text>
      </Box>

      <Box flexDirection="column" marginBottom={1}>
        <Text color={theme.primary}>What context would you like to add?</Text>
        <Text>
          <TextInput
            value={purpose}
            onChange={setPurpose}
            onSubmit={handleSubmit}
            focus={activeField === 'purpose'}
            placeholder="e.g., React best practices for this project"
          />
        </Text>
      </Box>

      <Box marginTop={1}>
        <Text color={theme.secondary}>
          {projectRoot
            ? `Will append to: ${projectRoot}/.null0/project.md`
            : `Will create: ~/.null0/context.md`}
        </Text>
      </Box>

      {error && (
        <Box marginTop={1}>
          <Text color={theme.error}>✗ {error}</Text>
        </Box>
      )}

      {isGenerating && (
        <Box marginTop={1}>
          <Text color={theme.success}>Analyzing global context and generating relevant content...</Text>
        </Box>
      )}
    </Box>
  )
}
