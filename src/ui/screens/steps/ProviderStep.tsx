import React from 'react'
import { Box, Text } from 'ink'
import { Select } from '../../components/index.js'

interface ProviderStepProps {
  onSelect: (provider: 'claude' | 'codex' | 'gemini') => void
  selected?: string
}

const providers = [
  { label: 'Claude Code', value: 'claude', description: "Claude Code login (subscription-based)" },
  { label: 'Codex', value: 'codex', description: "OpenAI Codex login (subscription-based)" },
  { label: 'Gemini', value: 'gemini', description: "Google API key (required)" }
]

export function ProviderStep({ onSelect, selected }: ProviderStepProps) {
  return (
    <Box flexDirection="column">
      <Text>Select your AI provider:</Text>
      <Box marginY={1}>
        <Select
          options={providers}
          onSelect={(v) => onSelect(v as 'claude' | 'codex' | 'gemini')}
          selected={selected}
        />
      </Box>
      <Box marginTop={1}>
        <Text color="#666">↑/↓ navigate  •  enter select</Text>
      </Box>
    </Box>
  )
}
