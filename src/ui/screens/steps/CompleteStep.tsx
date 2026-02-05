import React from 'react'
import { Box, Text } from 'ink'

export function CompleteStep() {
  return (
    <Box flexDirection="column">
      <Text color="green">✓ null0 is ready</Text>
      <Box marginY={1}>
        <Text>Your AI clone has been created.</Text>
      </Box>
      <Box flexDirection="column" marginY={1}>
        <Text color="#888">Files created:</Text>
        <Text>~/.null0/persona.md</Text>
        <Text>~/.null0/skills.md</Text>
        <Text>~/.null0/preferences.md</Text>
        <Text>~/.null0/config.json</Text>
      </Box>
      <Box flexDirection="column" marginY={1}>
        <Text color="#888">Get started:</Text>
        <Text bold color="green">  null0 chat</Text>
        <Text color="#666">  Launching chat now...</Text>
      </Box>
    </Box>
  )
}
