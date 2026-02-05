import React, { useState } from 'react'
import { Box, Text, useInput } from 'ink'
import { theme } from '../theme.js'
import { addDecisionTraining } from '../../storage/decisions.js'

interface DecisionTrainingWizardProps {
  onComplete: (result: string) => void
  onCancel: () => void
}

interface MCQOption {
  letter: string
  text: string
}

interface MCQuestion {
  question: string
  scenario: string
  options: MCQOption[]
}

const DECISION_QUESTIONS: MCQuestion[] = [
  {
    question: 'When faced with a tight deadline and technical debt in your codebase, you:',
    scenario: 'Your team has a product launch in 2 weeks, but the authentication system has known issues that could cause user frustration.',
    options: [
      { letter: 'A', text: 'Ship the feature as-is and fix issues post-launch' },
      { letter: 'B', text: 'Delay the launch to properly fix the technical debt' },
      { letter: 'C', text: 'Implement a minimal fix now and schedule proper refactoring' },
      { letter: 'D', text: 'Escalate to leadership for guidance on priorities' }
    ]
  },
  {
    question: 'A colleague suggests using a new, untested library for a critical feature. You:',
    scenario: 'The library could save 2 weeks of development time but has limited community support and no proven track record in production.',
    options: [
      { letter: 'A', text: 'Adopt it immediately to save time and stay cutting-edge' },
      { letter: 'B', text: 'Reject it and stick with proven, battle-tested solutions' },
      { letter: 'C', text: 'Prototype with it in a non-critical feature first' },
      { letter: 'D', text: 'Research alternatives and document a formal evaluation' }
    ]
  },
  {
    question: 'You discover a security vulnerability in production code. It\'s 11 PM on Friday. You:',
    scenario: 'The vulnerability could potentially expose user data, but no breach has occurred yet. Fixing it requires rolling back a recent deployment.',
    options: [
      { letter: 'A', text: 'Immediately roll back and fix it, regardless of the hour' },
      { letter: 'B', text: 'Document it and address it first thing Monday morning' },
      { letter: 'C', text: 'Apply a temporary patch and schedule proper fix for Monday' },
      { letter: 'D', text: 'Contact the security team and follow incident response protocol' }
    ]
  },
  {
    question: 'Your manager wants to add 5 new features mid-sprint. You:',
    scenario: 'Adding these features will push the team to work overtime and may compromise the quality of already committed work.',
    options: [
      { letter: 'A', text: 'Accept all features and motivate the team to deliver' },
      { letter: 'B', text: 'Push back firmly and refuse to change sprint scope' },
      { letter: 'C', text: 'Negotiate which features are most critical and defer others' },
      { letter: 'D', text: 'Accept them but document the impact on quality and timeline' }
    ]
  },
  {
    question: 'A junior developer asks for help on a problem you solved last month. You:',
    scenario: 'You have a tight deadline for your own tasks, but this developer is blocked and visibly frustrated.',
    options: [
      { letter: 'A', text: 'Drop everything and pair program with them immediately' },
      { letter: 'B', text: 'Send them documentation links and let them figure it out' },
      { letter: 'C', text: 'Schedule a 30-minute session after your current task' },
      { letter: 'D', text: 'Direct them to another team member who has more time' }
    ]
  }
]

export function DecisionTrainingWizard({ onComplete, onCancel }: DecisionTrainingWizardProps) {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [selectedOption, setSelectedOption] = useState(0)
  const [answers, setAnswers] = useState<Array<{ question: string; answer: string; option: string }>>([])
  const [isSubmitting, setIsSubmitting] = useState(false)

  const currentQuestion = DECISION_QUESTIONS[currentQuestionIndex]
  const isLastQuestion = currentQuestionIndex === DECISION_QUESTIONS.length - 1

  useInput(async (inputChar, key) => {
    if (isSubmitting) return

    if (key.escape) {
      onCancel()
    } else if (key.upArrow) {
      setSelectedOption(prev => Math.max(0, prev - 1))
    } else if (key.downArrow) {
      setSelectedOption(prev => Math.min(currentQuestion.options.length - 1, prev + 1))
    } else if (key.return) {
      await handleAnswerSubmit()
    } else if (inputChar && ['a', 'b', 'c', 'd'].includes(inputChar.toLowerCase())) {
      const index = inputChar.toLowerCase().charCodeAt(0) - 'a'.charCodeAt(0)
      if (index < currentQuestion.options.length) {
        setSelectedOption(index)
      }
    }
  })

  const handleAnswerSubmit = async () => {
    const selectedAnswer = currentQuestion.options[selectedOption]
    const newAnswer = {
      question: currentQuestion.question,
      answer: selectedAnswer.text,
      option: selectedAnswer.letter
    }

    const updatedAnswers = [...answers, newAnswer]
    setAnswers(updatedAnswers)

    if (isLastQuestion) {
      setIsSubmitting(true)
      try {
        // Save all decision training data
        for (const answer of updatedAnswers) {
          await addDecisionTraining({
            question: answer.question,
            answer: answer.answer,
            category: 'Decision Training',
            timestamp: new Date().toISOString()
          })
        }
        onComplete('Decision training complete! Your preferences have been saved to decisions.md')
      } catch (error: any) {
        onComplete(`Error saving decisions: ${error.message}`)
      }
    } else {
      setCurrentQuestionIndex(currentQuestionIndex + 1)
      setSelectedOption(0)
    }
  }

  return (
    <Box flexDirection="column" borderStyle="round" borderColor={theme.border} paddingX={2} paddingY={1}>
      <Box justifyContent="space-between" marginBottom={1}>
        <Text bold color={theme.primary}>Decision Training</Text>
        <Text color={theme.secondary}>Question {currentQuestionIndex + 1} of {DECISION_QUESTIONS.length}</Text>
      </Box>

      <Box flexDirection="column" marginBottom={1}>
        <Text color={theme.accent} bold>{currentQuestion.question}</Text>
        <Box marginTop={1}>
          <Text color={theme.secondary} dimColor italic>{currentQuestion.scenario}</Text>
        </Box>
      </Box>

      <Box flexDirection="column" marginY={1}>
        {currentQuestion.options.map((option, index) => (
          <Box key={option.letter} marginY={0}>
            <Text color={index === selectedOption ? theme.success : theme.secondary}>
              {index === selectedOption ? '▶ ' : '  '}
              <Text bold>{option.letter}.</Text> {option.text}
            </Text>
          </Box>
        ))}
      </Box>

      <Box marginTop={1}>
        <Text color={theme.secondary}>
          {isSubmitting ? 'Saving your decisions...' : '↑/↓ select • a-d quick select • enter confirm • esc cancel'}
        </Text>
      </Box>
    </Box>
  )
}
