import React, { useState } from 'react'
import { Box, Text, useInput } from 'ink'
import { theme, symbols } from '../../theme.js'

interface ResponsePrefsStepProps {
  onComplete: (prefs: {
    responseLength: 'concise' | 'balanced' | 'detailed'
    tone: 'formal' | 'casual' | 'technical'
    codeComments: 'minimal' | 'moderate' | 'verbose'
  }) => void
  onBack?: () => void
}

const sections = [
  {
    label: 'Response length',
    key: 'responseLength',
    options: [
      { value: 'concise', label: 'Concise — Short, direct answers' },
      { value: 'balanced', label: 'Balanced — Moderate detail' },
      { value: 'detailed', label: 'Detailed — Comprehensive explanations' }
    ]
  },
  {
    label: 'Tone preference',
    key: 'tone',
    options: [
      { value: 'formal', label: 'Formal — Professional language' },
      { value: 'casual', label: 'Casual — Conversational, relaxed' },
      { value: 'technical', label: 'Technical — Precise, jargon-friendly' }
    ]
  },
  {
    label: 'Code comments',
    key: 'codeComments',
    options: [
      { value: 'minimal', label: 'Minimal — Only when necessary' },
      { value: 'moderate', label: 'Moderate — Key sections explained' },
      { value: 'verbose', label: 'Verbose — Detailed explanations' }
    ]
  }
]

export function ResponsePrefsStep({ onComplete, onBack }: ResponsePrefsStepProps) {
  const [sectionIndex, setSectionIndex] = useState(0)
  const [optionIndex, setOptionIndex] = useState(0)
  const [selections, setSelections] = useState({
    responseLength: 'concise',
    tone: 'casual',
    codeComments: 'minimal'
  })

  const currentSection = sections[sectionIndex]

  useInput((input, key) => {
    if (key.upArrow) {
      setOptionIndex(i => (i > 0 ? i - 1 : currentSection.options.length - 1))
    }
    if (key.downArrow) {
      setOptionIndex(i => (i < currentSection.options.length - 1 ? i + 1 : 0))
    }
    if (key.leftArrow && sectionIndex > 0) {
      setSectionIndex(s => s - 1)
      setOptionIndex(0)
      return
    }
    if (onBack && key.escape) {
      onBack()
      return
    }
    if (key.return) {
      const newSelections = {
        ...selections,
        [currentSection.key]: currentSection.options[optionIndex].value
      }
      setSelections(newSelections)

      if (sectionIndex < sections.length - 1) {
        setSectionIndex(s => s + 1)
        setOptionIndex(0)
      } else {
        onComplete(newSelections as any)
      }
    }
  })

  return (
    <Box flexDirection="column">
      <Text bold>How do you like AI responses?</Text>
      <Text color="#666">Question {sectionIndex + 1} of {sections.length}</Text>
      <Box marginY={1} flexDirection="column">
        <Text color={theme.primary}>{currentSection.label}</Text>
        <Box marginTop={1} flexDirection="column">
          {currentSection.options.map((opt, oi) => {
            const isHighlighted = oi === optionIndex

            return (
              <Text key={opt.value}>
                <Text color={isHighlighted ? theme.primary : theme.secondary}>
                  {isHighlighted ? symbols.pointer : ' '}{' '}
                  {isHighlighted ? symbols.selected : symbols.unselected}{' '}
                </Text>
                <Text bold={isHighlighted}>{opt.label}</Text>
              </Text>
            )
          })}
        </Box>
      </Box>
      <Text color="#666">
        {sectionIndex > 0 && '← back  •  '}
        ↑/↓ navigate  •  enter select
        {onBack && '  •  esc previous step'}
      </Text>
    </Box>
  )
}
