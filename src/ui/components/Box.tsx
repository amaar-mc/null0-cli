import React from 'react'
import { Box as InkBox, Text } from 'ink'
import { theme } from '../theme.js'

interface StyledBoxProps {
  children: React.ReactNode
  title?: string
  width?: number
}

export function StyledBox({ children, title, width = 65 }: StyledBoxProps) {
  const border = '─'.repeat(width - 2)

  return (
    <InkBox flexDirection="column">
      <Text color={theme.border}>┌{border}┐</Text>
      {title && (
        <>
          <Text color={theme.border}>│ <Text color={theme.primary} bold>{title}</Text></Text>
          <Text color={theme.border}>│</Text>
        </>
      )}
      <InkBox flexDirection="column" paddingX={2}>
        {children}
      </InkBox>
      <Text color={theme.border}>└{border}┘</Text>
    </InkBox>
  )
}
