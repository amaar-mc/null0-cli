import React from 'react'
import { Box, Text } from 'ink'
import { Select } from '../../components/index.js'
import { modelsByProvider } from '../../../models.js'

interface ModelStepProps {
  provider: 'claude' | 'codex' | 'gemini'
  onSelect: (model: string) => void
  selected?: string
}

export function ModelStep({ provider, onSelect, selected }: ModelStepProps) {
  const models = modelsByProvider[provider]

  return (
    <Box flexDirection="column">
      <Text>Select your default model:</Text>
      <Box marginY={1}>
        <Select
          options={models}
          onSelect={onSelect}
          selected={selected}
        />
      </Box>
      <Box marginTop={1}>
        <Text color="#666">↑/↓ navigate  •  enter select</Text>
      </Box>
    </Box>
  )
}
