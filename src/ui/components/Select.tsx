import React, { useState } from 'react'
import { Box, Text, useInput } from 'ink'
import { theme, symbols } from '../theme.js'

interface Option {
  label: string
  value: string
  description?: string
}

interface SelectProps {
  options: Option[]
  onSelect: (value: string) => void
  selected?: string
}

export function Select({ options, onSelect, selected }: SelectProps) {
  const [highlightIndex, setHighlightIndex] = useState(
    selected ? options.findIndex(o => o.value === selected) : 0
  )

  useInput((input, key) => {
    if (key.upArrow) {
      setHighlightIndex(i => (i > 0 ? i - 1 : options.length - 1))
    }
    if (key.downArrow) {
      setHighlightIndex(i => (i < options.length - 1 ? i + 1 : 0))
    }
    if (key.return) {
      onSelect(options[highlightIndex].value)
    }
  })

  return (
    <Box flexDirection="column">
      {options.map((option, index) => {
        const isHighlighted = index === highlightIndex
        const isSelected = option.value === selected
        return (
          <Box key={option.value} flexDirection="column" marginBottom={1}>
            <Text>
              <Text color={isHighlighted ? theme.primary : theme.secondary}>
                {isHighlighted ? symbols.pointer : ' '}{' '}
              </Text>
              <Text color={theme.primary}>
                {isSelected ? symbols.selected : symbols.unselected}{' '}
              </Text>
              <Text bold={isHighlighted}>{option.label}</Text>
            </Text>
            {option.description && (
              <Text color={theme.secondary}>    {option.description}</Text>
            )}
          </Box>
        )
      })}
    </Box>
  )
}
