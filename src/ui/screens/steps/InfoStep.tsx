import React, { useState } from 'react'
import { Box, Text, useInput } from 'ink'
import { theme, symbols } from '../../theme.js'

interface InfoStepProps {
  onComplete: (info: { name: string; role: string; currentProject: string }) => void
  onBack?: () => void
  initial?: { name?: string; role?: string; currentProject?: string }
}

const roleOptions = [
  'Software Engineer',
  'Product Manager',
  'Designer',
  'Data Scientist',
  'Student',
  'Entrepreneur',
  'Other'
]

export function InfoStep({ onComplete, onBack, initial }: InfoStepProps) {
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const [name, setName] = useState(initial?.name || '')
  const [role, setRole] = useState(initial?.role || '')
  const [currentProject, setCurrentProject] = useState(initial?.currentProject || '')
  const [roleOptionIndex, setRoleOptionIndex] = useState(0)
  const [customRole, setCustomRole] = useState('')

  useInput((input, key) => {
    // Name input (question 0)
    if (currentQuestion === 0) {
      if (key.return && name) {
        setCurrentQuestion(1)
        return
      }
      if (key.backspace || key.delete) {
        setName(v => v.slice(0, -1))
        return
      }
      if (onBack && key.escape) {
        onBack()
        return
      }
      if (input && !key.ctrl && !key.meta) {
        setName(v => v + input)
      }
      return
    }

    // Role selection (question 1)
    if (currentQuestion === 1 && roleOptions[roleOptionIndex] !== 'Other') {
      if (key.upArrow) {
        setRoleOptionIndex(i => (i > 0 ? i - 1 : roleOptions.length - 1))
        return
      }
      if (key.downArrow) {
        setRoleOptionIndex(i => (i < roleOptions.length - 1 ? i + 1 : 0))
        return
      }
      if (key.leftArrow) {
        setCurrentQuestion(0)
        return
      }
      if (key.return) {
        const selected = roleOptions[roleOptionIndex]
        if (selected === 'Other') {
          // Stay on this question but allow custom input
          return
        }
        setRole(selected)
        setCurrentQuestion(2)
        return
      }
      if (onBack && key.escape) {
        onBack()
        return
      }
      return
    }

    // Custom role input (question 1, "Other" selected)
    if (currentQuestion === 1 && roleOptions[roleOptionIndex] === 'Other') {
      if (key.return && customRole) {
        setRole(customRole)
        setCurrentQuestion(2)
        return
      }
      if (key.backspace || key.delete) {
        setCustomRole(v => v.slice(0, -1))
        return
      }
      if (key.leftArrow && !customRole) {
        setRoleOptionIndex(0)
        return
      }
      if (input && !key.ctrl && !key.meta) {
        setCustomRole(v => v + input)
      }
      return
    }

    // Project input (question 2)
    if (currentQuestion === 2) {
      if (key.return && currentProject) {
        onComplete({ name, role, currentProject })
        return
      }
      if (key.backspace || key.delete) {
        setCurrentProject(v => v.slice(0, -1))
        return
      }
      if (key.leftArrow) {
        setCurrentQuestion(1)
        return
      }
      if (onBack && key.escape) {
        onBack()
        return
      }
      if (input && !key.ctrl && !key.meta) {
        setCurrentProject(v => v + input)
      }
    }
  })

  return (
    <Box flexDirection="column">
      <Text bold>Tell us about yourself</Text>
      <Text color="#666">Question {currentQuestion + 1} of 3</Text>
      <Box marginY={1} flexDirection="column">
        {currentQuestion === 0 && (
          <>
            <Text color={theme.primary}>What's your name?</Text>
            <Box marginTop={1}>
              <Text>
                <Text>{name}</Text>
                <Text color="#ffffff">▌</Text>
              </Text>
            </Box>
            {!name && (
              <Text color={theme.secondary} dimColor>e.g., Alex</Text>
            )}
          </>
        )}

        {currentQuestion === 1 && roleOptions[roleOptionIndex] !== 'Other' && (
          <>
            <Text color={theme.primary}>What do you do?</Text>
            <Box marginTop={1} flexDirection="column">
              {roleOptions.map((opt, i) => {
                const isHighlighted = i === roleOptionIndex
                return (
                  <Text key={opt}>
                    <Text color={isHighlighted ? theme.primary : theme.secondary}>
                      {isHighlighted ? symbols.pointer : ' '}{' '}
                      {isHighlighted ? symbols.selected : symbols.unselected}{' '}
                    </Text>
                    <Text bold={isHighlighted}>{opt}</Text>
                  </Text>
                )
              })}
            </Box>
          </>
        )}

        {currentQuestion === 1 && roleOptions[roleOptionIndex] === 'Other' && (
          <>
            <Text color={theme.primary}>What do you do? (custom)</Text>
            <Box marginTop={1}>
              <Text>
                <Text>{customRole}</Text>
                <Text color="#ffffff">▌</Text>
              </Text>
            </Box>
            {!customRole && (
              <Text color={theme.secondary} dimColor>Type your role and press enter</Text>
            )}
          </>
        )}

        {currentQuestion === 2 && (
          <>
            <Text color={theme.primary}>What are you currently working on?</Text>
            <Box marginTop={1}>
              <Text>
                <Text>{currentProject}</Text>
                <Text color="#ffffff">▌</Text>
              </Text>
            </Box>
            {!currentProject && (
              <Text color={theme.secondary} dimColor>e.g., Building AI tools</Text>
            )}
          </>
        )}
      </Box>
      <Box marginTop={1}>
        <Text color="#666">
          {currentQuestion > 0 && '← back  •  '}
          {currentQuestion === 1 && roleOptions[roleOptionIndex] !== 'Other' ? '↑/↓ navigate  •  ' : ''}
          enter continue
          {onBack && '  •  esc previous step'}
        </Text>
      </Box>
    </Box>
  )
}
