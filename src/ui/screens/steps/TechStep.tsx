import React, { useState } from 'react'
import { Box, Text, useInput } from 'ink'
import { theme, symbols } from '../../theme.js'

interface TechStepProps {
  onComplete: (tech: { languages: string[]; frameworks: string[]; tools: string[] }) => void
  onBack?: () => void
}

const categories = [
  {
    label: 'Languages',
    key: 'languages',
    options: ['TypeScript', 'JavaScript', 'Python', 'Go', 'Rust', 'Java', 'C++', 'Swift']
  },
  {
    label: 'Frameworks',
    key: 'frameworks',
    options: ['React', 'Vue', 'Svelte', 'Node.js', 'Next.js', 'Express', 'Django', 'FastAPI']
  },
  {
    label: 'Tools',
    key: 'tools',
    options: ['Git', 'VS Code', 'Vim', 'Docker', 'Kubernetes']
  }
]

export function TechStep({ onComplete, onBack }: TechStepProps) {
  const [categoryIndex, setCategoryIndex] = useState(0)
  const [optionIndex, setOptionIndex] = useState(0)
  const [selections, setSelections] = useState<Record<string, Set<string>>>({
    languages: new Set(['TypeScript', 'JavaScript']),
    frameworks: new Set(['React', 'Node.js']),
    tools: new Set(['Git', 'VS Code'])
  })

  const currentCategory = categories[categoryIndex]
  const cols = 3

  useInput((input, key) => {
    if (key.upArrow) {
      setOptionIndex(i => (i >= cols ? i - cols : i))
    }
    if (key.downArrow) {
      const maxI = currentCategory.options.length - 1
      setOptionIndex(i => (i + cols <= maxI ? i + cols : i))
    }
    if (key.leftArrow) {
      if (categoryIndex > 0) {
        setCategoryIndex(c => c - 1)
        setOptionIndex(0)
      } else {
        setOptionIndex(i => (i > 0 ? i - 1 : i))
      }
    }
    if (key.rightArrow) {
      setOptionIndex(i => (i < currentCategory.options.length - 1 ? i + 1 : i))
    }
    if (input === ' ') {
      const opt = currentCategory.options[optionIndex]
      setSelections(s => {
        const newSet = new Set(s[currentCategory.key])
        if (newSet.has(opt)) {
          newSet.delete(opt)
        } else {
          newSet.add(opt)
        }
        return { ...s, [currentCategory.key]: newSet }
      })
    }
    if (onBack && key.escape) {
      onBack()
      return
    }
    if (key.return) {
      if (categoryIndex < categories.length - 1) {
        setCategoryIndex(c => c + 1)
        setOptionIndex(0)
      } else {
        onComplete({
          languages: Array.from(selections.languages),
          frameworks: Array.from(selections.frameworks),
          tools: Array.from(selections.tools)
        })
      }
    }
  })

  const rows: string[][] = []
  for (let i = 0; i < currentCategory.options.length; i += cols) {
    rows.push(currentCategory.options.slice(i, i + cols))
  }

  return (
    <Box flexDirection="column">
      <Text bold>Languages & Frameworks</Text>
      <Text color="#666">Category {categoryIndex + 1} of {categories.length}: {currentCategory.label}</Text>
      <Box marginY={1} flexDirection="column">
        <Text color={theme.primary}>{currentCategory.label}</Text>
        <Box marginTop={1} flexDirection="column">
          {rows.map((row, ri) => (
            <Box key={ri} gap={2}>
              {row.map((opt, oi) => {
                const flatIndex = ri * cols + oi
                const isHighlighted = flatIndex === optionIndex
                const isSelected = selections[currentCategory.key].has(opt)
                return (
                  <Text key={opt}>
                    <Text color={isHighlighted ? theme.primary : theme.secondary}>
                      [{isSelected ? symbols.checked : ' '}]
                    </Text>
                    <Text bold={isHighlighted}> {opt.padEnd(12)}</Text>
                  </Text>
                )
              })}
            </Box>
          ))}
        </Box>
      </Box>
      <Text color="#666">
        {categoryIndex > 0 && '← back  •  '}
        ↑/↓/←/→ navigate  •  space toggle  •  enter continue
        {onBack && '  •  esc previous step'}
      </Text>
    </Box>
  )
}
