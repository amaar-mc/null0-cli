import React, { useState } from 'react'
import { Box, Text, useInput } from 'ink'
import Spinner from 'ink-spinner'
import { theme } from '../theme.js'
import { analyzeToneAndStore, updateToneProfile } from '../../memory/tone-analyzer.js'
import { readToneProfile } from '../../storage/tone.js'

interface TrainWizardProps {
  onComplete: (result: string) => void
  onCancel: () => void
}

type TrainMode = 'select' | 'essay' | 'prompt' | 'analyzing' | 'complete'

const TRAINING_PROMPTS = [
  'Describe a challenging technical problem you recently solved and how you approached it.',
  'What are your thoughts on code quality and technical debt? Write a few paragraphs.',
  'Describe your ideal work environment and collaboration style.',
  'Write about a time when you had to make a difficult decision. What factors did you consider?',
  'What motivates you in your work? What are you passionate about?'
]

export function TrainWizard({ onComplete, onCancel }: TrainWizardProps) {
  const [mode, setMode] = useState<TrainMode>('select')
  const [selectedMode, setSelectedMode] = useState(0)
  const [input, setInput] = useState('')
  const [promptIndex, setPromptIndex] = useState(0)
  const [collectedSamples, setCollectedSamples] = useState<string[]>([])
  const [analysisResult, setAnalysisResult] = useState('')
  const [analysisError, setAnalysisError] = useState<string | null>(null)

  const modes = [
    { label: 'Paste Writing Sample', value: 'essay', description: 'Paste an essay or text you\'ve written' },
    { label: 'Answer AI Prompts', value: 'prompt', description: 'Respond to questions in your natural style' }
  ]

  useInput(async (inputChar, key) => {
    if (mode === 'select') {
      if (key.upArrow) {
        setSelectedMode(prev => Math.max(0, prev - 1))
      } else if (key.downArrow) {
        setSelectedMode(prev => Math.min(modes.length - 1, prev + 1))
      } else if (key.return) {
        setMode(modes[selectedMode].value as 'essay' | 'prompt')
      } else if (key.escape) {
        onCancel()
      }
    } else if (mode === 'essay' || mode === 'prompt') {
      if (key.escape) {
        onCancel()
      } else if (key.return && (key.ctrl || key.meta || key.shift)) {
        // Ctrl+Enter / Cmd+Enter / Shift+Enter to submit
        if (input.trim()) {
          await handleSubmit(input.trim())
        }
      } else if (key.return) {
        setInput(prev => `${prev}\n`)
      } else if (key.backspace || key.delete) {
        setInput(prev => prev.slice(0, -1))
      } else if (inputChar && !key.ctrl && !key.meta) {
        setInput(prev => prev + inputChar)
      }
    } else if (mode === 'complete') {
      onComplete(analysisResult)
    }
  })

  const handleSubmit = async (text: string) => {
    collectedSamples.push(text)
    setCollectedSamples([...collectedSamples])
    setInput('')

    if (mode === 'essay') {
      // After essay, analyze immediately
      setMode('analyzing')
      await performAnalysis([text])
    } else if (mode === 'prompt') {
      // After prompt response, ask if they want to continue or analyze
      if (promptIndex < TRAINING_PROMPTS.length - 1) {
        setPromptIndex(promptIndex + 1)
      } else {
        // All prompts done, analyze
        setMode('analyzing')
        await performAnalysis(collectedSamples)
      }
    }
  }

  const performAnalysis = async (samples: string[]) => {
    try {
      const combinedText = samples.join('\n\n---\n\n')

      // Check if tone profile exists
      const existingProfile = await readToneProfile()

      let result: string
      if (existingProfile.trim()) {
        // Update existing profile
        result = await updateToneProfile(existingProfile, combinedText)
      } else {
        // Create new profile
        result = await analyzeToneAndStore(combinedText)
      }

      setAnalysisError(null)
      setAnalysisResult(result)
      setMode('complete')
    } catch (error: any) {
      setAnalysisError(error?.message || 'Unknown error')
      setAnalysisResult('')
      setMode('complete')
    }
  }

  if (mode === 'select') {
    return (
      <Box flexDirection="column" borderStyle="round" borderColor={theme.border} paddingX={2} paddingY={1}>
        <Text bold color={theme.primary}>Train Your AI Clone</Text>
        <Text color={theme.secondary}>Choose training mode:</Text>
        <Box marginTop={1} flexDirection="column">
          {modes.map((modeOption, index) => (
            <Box key={modeOption.value} marginY={0}>
              <Text color={index === selectedMode ? theme.success : theme.secondary}>
                {index === selectedMode ? '▶ ' : '  '}
                {modeOption.label}
              </Text>
            </Box>
          ))}
        </Box>
        <Box marginTop={1}>
          <Text color={theme.secondary}>↑/↓ select • enter confirm • esc cancel</Text>
        </Box>
      </Box>
    )
  }

  if (mode === 'essay') {
    return (
      <Box flexDirection="column" borderStyle="round" borderColor={theme.border} paddingX={2} paddingY={1}>
        <Text bold color={theme.primary}>Paste Your Writing Sample</Text>
        <Text color={theme.secondary}>Paste an essay, email, or text you've written</Text>
        <Box marginTop={1} flexDirection="column">
          <Text color={theme.accent}>▌</Text>
          <Text wrap="wrap">{input}</Text>
          <Text color={theme.accent}>▌</Text>
        </Box>
        <Box marginTop={1}>
          <Text color={theme.secondary}>Ctrl/Cmd/Shift+Enter submit • esc cancel</Text>
        </Box>
      </Box>
    )
  }

  if (mode === 'prompt') {
    return (
      <Box flexDirection="column" borderStyle="round" borderColor={theme.border} paddingX={2} paddingY={1}>
        <Text bold color={theme.primary}>Answer in Your Natural Style</Text>
        <Text color={theme.warning}>Prompt {promptIndex + 1} of {TRAINING_PROMPTS.length}</Text>
        <Box marginTop={1}>
          <Text color={theme.primary}>{TRAINING_PROMPTS[promptIndex]}</Text>
        </Box>
        <Box marginTop={1} flexDirection="column">
          <Text color={theme.accent}>Your response:</Text>
          <Text wrap="wrap">{input}</Text>
          <Text color={theme.accent}>▌</Text>
        </Box>
        <Box marginTop={1}>
          <Text color={theme.secondary}>Ctrl/Cmd/Shift+Enter submit • esc cancel</Text>
        </Box>
      </Box>
    )
  }

  if (mode === 'analyzing') {
    return (
      <Box flexDirection="column" borderStyle="round" borderColor={theme.border} paddingX={2} paddingY={1}>
        <Text bold color={theme.primary}>Analyzing Your Writing Style...</Text>
        <Box marginTop={1}>
          <Text color={theme.secondary}>
            <Spinner type="dots" /> Performing deep tone analysis
          </Text>
        </Box>
        <Text color={theme.secondary}>This may take 30-60 seconds...</Text>
      </Box>
    )
  }

  if (mode === 'complete') {
    return (
      <Box flexDirection="column" borderStyle="round" borderColor={theme.border} paddingX={2} paddingY={1}>
        {analysisError ? (
          <>
            <Text bold color={theme.warning}>Tone Analysis Failed</Text>
            <Text color={theme.secondary}>No changes were made to tone.md.</Text>
            <Box marginTop={1}>
              <Text color={theme.secondary}>Error: {analysisError}</Text>
            </Box>
          </>
        ) : (
          <>
            <Text bold color={theme.success}>✓ Tone Analysis Complete</Text>
            <Text color={theme.secondary}>Your writing style profile has been saved to tone.md</Text>
            <Box marginTop={1}>
              <Text color={theme.primary}>Analysis Preview:</Text>
            </Box>
            <Box marginTop={1}>
              <Text color={theme.secondary}>{analysisResult.slice(0, 200)}...</Text>
            </Box>
          </>
        )}
        <Box marginTop={1}>
          <Text color={theme.secondary}>Press any key to continue</Text>
        </Box>
      </Box>
    )
  }

  return null
}
