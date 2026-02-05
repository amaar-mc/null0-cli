import React, { useState } from 'react'
import { Box, Text, useInput } from 'ink'
import { theme } from '../theme.js'

interface TrainModeSelectorProps {
  onSelect: (mode: 'tone' | 'decision') => void
  onCancel: () => void
}

const TRAIN_MODES = [
  {
    value: 'tone' as const,
    label: 'Tone & Writing Style',
    description: 'Train your AI clone on your writing style, vocabulary, and communication patterns'
  },
  {
    value: 'decision' as const,
    label: 'Decision-Making Patterns',
    description: 'Answer scenario-based questions to help AI understand your decision-making process'
  }
]

export function TrainModeSelector({ onSelect, onCancel }: TrainModeSelectorProps) {
  const [selectedIndex, setSelectedIndex] = useState(0)

  useInput((inputChar, key) => {
    if (key.upArrow) {
      setSelectedIndex(prev => Math.max(0, prev - 1))
    } else if (key.downArrow) {
      setSelectedIndex(prev => Math.min(TRAIN_MODES.length - 1, prev + 1))
    } else if (key.return) {
      onSelect(TRAIN_MODES[selectedIndex].value)
    } else if (key.escape) {
      onCancel()
    }
  })

  return (
    <Box flexDirection="column" borderStyle="round" borderColor={theme.border} paddingX={2} paddingY={1}>
      <Text bold color={theme.primary}>Train Your AI Clone</Text>
      <Text color={theme.secondary}>Choose what to train:</Text>

      <Box marginTop={1} flexDirection="column">
        {TRAIN_MODES.map((mode, index) => (
          <Box key={mode.value} flexDirection="column" marginY={1}>
            <Box>
              <Text color={index === selectedIndex ? theme.success : theme.secondary}>
                {index === selectedIndex ? '▶ ' : '  '}
                <Text bold>{mode.label}</Text>
              </Text>
            </Box>
            <Box marginLeft={3}>
              <Text color={theme.secondary} dimColor>
                {mode.description}
              </Text>
            </Box>
          </Box>
        ))}
      </Box>

      <Box marginTop={1}>
        <Text color={theme.secondary}>↑/↓ select • enter confirm • esc cancel</Text>
      </Box>
    </Box>
  )
}
