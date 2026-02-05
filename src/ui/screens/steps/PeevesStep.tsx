import React, { useState } from 'react'
import { Box, Text, useInput } from 'ink'
import { theme, symbols } from '../../theme.js'

interface PeevesStepProps {
  onComplete: (peeves: string[]) => void
}

const peeves = [
  'Over-explaining simple things',
  'Adding unnecessary comments to code',
  'Being too cautious with warnings',
  'Asking for confirmation too often',
  'Using emojis',
  'Being too verbose',
  'Not showing code directly'
]

export function PeevesStep({ onComplete }: PeevesStepProps) {
  const [highlightIndex, setHighlightIndex] = useState(0)
  const [selected, setSelected] = useState<Set<string>>(new Set([
    'Over-explaining simple things',
    'Adding unnecessary comments to code',
    'Using emojis'
  ]))

  useInput((input, key) => {
    if (key.upArrow) {
      setHighlightIndex(i => (i > 0 ? i - 1 : peeves.length - 1))
    }
    if (key.downArrow) {
      setHighlightIndex(i => (i < peeves.length - 1 ? i + 1 : 0))
    }
    if (input === ' ') {
      const peeve = peeves[highlightIndex]
      setSelected(s => {
        const newSet = new Set(s)
        if (newSet.has(peeve)) {
          newSet.delete(peeve)
        } else {
          newSet.add(peeve)
        }
        return newSet
      })
    }
    if (key.return) {
      onComplete(Array.from(selected))
    }
  })

  return (
    <Box flexDirection="column">
      <Text bold>Any pet peeves with AI assistants?</Text>
      <Text color="#888">Select all that apply:</Text>
      <Box marginY={1} flexDirection="column">
        {peeves.map((peeve, index) => {
          const isHighlighted = index === highlightIndex
          const isSelected = selected.has(peeve)
          return (
            <Text key={peeve}>
              <Text color={isHighlighted ? theme.primary : theme.secondary}>
                [{isSelected ? symbols.checked : ' '}]
              </Text>
              <Text bold={isHighlighted}> {peeve}</Text>
            </Text>
          )
        })}
      </Box>
      <Text color="#666">↑/↓ navigate  •  space toggle  •  enter continue</Text>
    </Box>
  )
}
