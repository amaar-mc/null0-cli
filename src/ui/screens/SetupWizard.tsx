import React, { useState, useRef } from 'react'
import { Box, Text, useInput } from 'ink'
import Spinner from 'ink-spinner'
import { StyledBox, ProgressIndicator } from '../components/index.js'
import { ProviderStep, AuthStep, ModelStep, InfoStep, ResponsePrefsStep, TechStep, PeevesStep, CompleteStep } from './steps/index.js'
import { generatePersonaFiles } from '../../persona/index.js'

export interface SetupData {
  provider: 'claude' | 'codex' | 'gemini'
  model: string
  name: string
  role: string
  currentProject: string
  responseLength: 'concise' | 'balanced' | 'detailed'
  tone: 'formal' | 'casual' | 'technical'
  codeComments: 'minimal' | 'moderate' | 'verbose'
  languages: string[]
  frameworks: string[]
  tools: string[]
  petPeeves: string[]
}

interface SetupWizardProps {
  onComplete: (data: SetupData) => void
  onCancel: () => void
}

type Step = 'provider' | 'auth' | 'model' | 'info' | 'response' | 'tech' | 'peeves' | 'imports' | 'complete'

const ASCII_ART = [
  '                    $$\\ $$\\  $$$$$$\\  ',
  '                    $$ |$$ |$$$ __$$\\ ',
  '$$$$$$$\\  $$\\   $$\\ $$ |$$ |$$$$\\ $$ |',
  '$$  __$$\\ $$ |  $$ |$$ |$$ |$$\\$$\\$$ |',
  '$$ |  $$ |$$ |  $$ |$$ |$$ |$$ \\$$$$ |',
  '$$ |  $$ |$$ |  $$ |$$ |$$ |$$ |\\$$$ |',
  '$$ |  $$ |\\$$$$$$  |$$ |$$ |\\$$$$$$  /',
  '\\__|  \\__| \\______/ \\__|\\__| \\______/ '
]

export function SetupWizard({ onComplete, onCancel }: SetupWizardProps) {
  const [step, setStep] = useState<Step>('provider')
  const [data, setData] = useState<Partial<SetupData>>({})
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const completionStarted = useRef(false)

  useInput((input, key) => {
    if (key.escape) {
      onCancel()
    }
  })

  const stepNumber = {
    provider: 1, auth: 1, model: 2, info: 3,
    response: 4, tech: 5, peeves: 5, imports: 6, complete: 5
  }[step]

  const totalSteps = 5

  const renderStep = () => {
    switch (step) {
      case 'provider':
        return (
          <ProviderStep
            selected={data.provider}
            onSelect={(provider) => {
              setData(d => ({ ...d, provider }))
              setStep('auth')
            }}
          />
        )
      case 'auth':
        return (
          <AuthStep
            provider={data.provider!}
            onComplete={() => setStep('model')}
            onError={(err) => console.error(err)}
          />
        )
      case 'model':
        return (
          <ModelStep
            provider={data.provider!}
            selected={data.model}
            onSelect={(model) => {
              setData(d => ({ ...d, model }))
              setStep('info')
            }}
          />
        )
      case 'info':
        return (
          <InfoStep
            initial={{ name: data.name, role: data.role, currentProject: data.currentProject }}
            onComplete={(info) => {
              setData(d => ({ ...d, ...info }))
              setStep('response')
            }}
          />
        )
      case 'response':
        if (isGenerating) {
          return (
            <Box flexDirection="column">
              <Text color="#888">
                <Spinner type="dots" /> Setting up your persona...
              </Text>
            </Box>
          )
        }
        return (
          <ResponsePrefsStep
            onComplete={async (prefs) => {
              const fullData = {
                ...data,
                ...prefs,
                languages: [],
                frameworks: [],
                tools: [],
                petPeeves: ['Using emojis', 'Over-explaining simple things']
              } as SetupData
              try {
                setIsGenerating(true)
                await generatePersonaFiles(fullData)
                setData(fullData)
                setStep('complete')
                if (!completionStarted.current) {
                  completionStarted.current = true
                  setTimeout(() => onComplete(fullData), 1200)
                }
              } catch (error: any) {
                setIsGenerating(false)
                setErrorMessage(error?.message || 'Failed to generate persona files')
              }
            }}
          />
        )
      case 'tech':
        return (
          <TechStep
            onComplete={(tech) => {
              setData(d => ({ ...d, ...tech }))
              setStep('peeves')
            }}
          />
        )
      case 'peeves':
        if (isGenerating) {
          return (
            <Box flexDirection="column">
              <Text color="#888">
                <Spinner type="dots" /> Setting up your persona...
              </Text>
            </Box>
          )
        }
        return (
          <PeevesStep
            onComplete={async (peeves) => {
              const fullData = { ...data, petPeeves: peeves } as SetupData
              try {
                setIsGenerating(true)
                await generatePersonaFiles(fullData)
                setData(fullData)
                setStep('complete')
                if (!completionStarted.current) {
                  completionStarted.current = true
                  setTimeout(() => onComplete(fullData), 1200)
                }
              } catch (error: any) {
                setIsGenerating(false)
                setErrorMessage(error?.message || 'Failed to generate persona files')
              }
            }}
          />
        )
      case 'complete':
        return <CompleteStep />
      default:
        return <Text>Step: {step} (not implemented)</Text>
    }
  }

  return (
    <StyledBox width={67}>
      <Box flexDirection="column" marginBottom={1}>
        {ASCII_ART.map((line, index) => (
          <Text key={`ascii-${index}`} color="#ffffff">{line}</Text>
        ))}
        <Text color="#ffffff" bold>null0</Text>
        <Text color="#888" dimColor>Your AI Clone</Text>
      </Box>
      <Box marginY={1}>
        <Text color="#444">{'─'.repeat(63)}</Text>
      </Box>

      {renderStep()}

      {errorMessage && (
        <Box marginTop={1}>
          <Text color="red">✗ {errorMessage}</Text>
        </Box>
      )}

      <Box marginTop={2}>
        <ProgressIndicator
          current={stepNumber}
          total={totalSteps}
          label={`Step ${stepNumber} of ${totalSteps}`}
        />
      </Box>
    </StyledBox>
  )
}
