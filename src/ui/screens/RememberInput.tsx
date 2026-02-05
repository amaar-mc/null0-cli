import React, { useState } from 'react'
import { Box, Text, useInput, useFocus } from 'ink'
import TextInput from 'ink-text-input'
import { theme } from '../theme.js'
import { isInProject } from '../../memory/memory.js'

interface RememberInputProps {
  onComplete: (text: string, useProject: boolean) => void
  onCancel: () => void
}

export function RememberInput({ onComplete, onCancel }: RememberInputProps) {
  const [text, setText] = useState('')
  const inProject = isInProject()

  const { isFocused } = useFocus({ autoFocus: true })

  useInput((input, key) => {
    if (!isFocused) return

    if (key.escape) {
      onCancel()
      return
    }
  })

  const handleSubmit = () => {
    if (!text.trim()) {
      return
    }
    onComplete(text.trim(), inProject)
  }

  return (
    <Box flexDirection="column" paddingX={2} paddingY={1}>
      <Text bold color={theme.primary}>Remember</Text>
      <Text color={theme.secondary}>
        {inProject ? 'Adding to project memory' : 'Adding to global memory'}
      </Text>
      <Text color={theme.secondary}>Submit: Enter • Cancel: Esc</Text>
      <Box marginTop={1} marginBottom={1}>
        <Text color={theme.border}>{'─'.repeat(60)}</Text>
      </Box>

      <Box flexDirection="column" marginBottom={1}>
        <Text color={theme.primary}>What would you like to remember?</Text>
        <Text>
          <TextInput
            value={text}
            onChange={setText}
            onSubmit={handleSubmit}
            focus={true}
            placeholder="e.g., I prefer tabs over spaces"
          />
        </Text>
      </Box>
    </Box>
  )
}
