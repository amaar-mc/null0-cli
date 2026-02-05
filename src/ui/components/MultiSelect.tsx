import React, { useState } from 'react'
import { Box, Text, useInput } from 'ink'
import { theme, symbols } from '../theme.js'

interface Option {
  label: string
  value: string
}

interface MultiSelectProps {
  options: Option[]
  selected: string[]
  onSubmit: (selected: string[]) => void
  columns?: number
}

export function MultiSelect({ options, selected: initialSelected, onSubmit, columns = 3 }: MultiSelectProps) {
  const [highlightIndex, setHighlightIndex] = useState(0)
  const [selected, setSelected] = useState<Set<string>>(new Set(initialSelected))

  useInput((input, key) => {
    if (key.upArrow) {
      setHighlightIndex(i => (i >= columns ? i - columns : i))
    }
    if (key.downArrow) {
      setHighlightIndex(i => (i + columns < options.length ? i + columns : i))
    }
    if (key.leftArrow) {
      setHighlightIndex(i => (i > 0 ? i - 1 : i))
    }
    if (key.rightArrow) {
      setHighlightIndex(i => (i < options.length - 1 ? i + 1 : i))
    }
    if (input === ' ') {
      const value = options[highlightIndex].value
      setSelected(s => {
        const newSet = new Set(s)
        if (newSet.has(value)) {
          newSet.delete(value)
        } else {
          newSet.add(value)
        }
        return newSet
      })
    }
    if (key.return) {
      onSubmit(Array.from(selected))
    }
  })

  const rows: Option[][] = []
  for (let i = 0; i < options.length; i += columns) {
    rows.push(options.slice(i, i + columns))
  }

  return (
    <Box flexDirection="column">
      {rows.map((row, rowIndex) => (
        <Box key={rowIndex} gap={2}>
          {row.map((option, colIndex) => {
            const index = rowIndex * columns + colIndex
            const isHighlighted = index === highlightIndex
            const isSelected = selected.has(option.value)
            return (
              <Text key={option.value}>
                <Text color={isHighlighted ? theme.primary : theme.secondary}>
                  [{isSelected ? symbols.checked : symbols.unchecked}]
                </Text>
                <Text bold={isHighlighted}> {option.label}</Text>
              </Text>
            )
          })}
        </Box>
      ))}
    </Box>
  )
}
