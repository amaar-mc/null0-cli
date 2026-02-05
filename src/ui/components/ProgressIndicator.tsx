import React from 'react'
import { Box, Text } from 'ink'
import { theme, symbols } from '../theme.js'

interface ProgressIndicatorProps {
  current: number
  total: number
  label?: string
}

export function ProgressIndicator({ current, total, label }: ProgressIndicatorProps) {
  const dots = Array.from({ length: total }, (_, i) =>
    i < current ? symbols.selected : symbols.unselected
  ).join(' ')

  return (
    <Box justifyContent="space-between" width="100%">
      {label && <Text color={theme.secondary}>{label}</Text>}
      <Text color={theme.secondary}>{dots}</Text>
    </Box>
  )
}
