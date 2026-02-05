import React, { useEffect, useState } from 'react'
import { Box, Text, useInput } from 'ink'
import { theme } from '../theme.js'

interface TextInputProps {
  label: string
  placeholder?: string
  value?: string
  onChange?: (value: string) => void
  onSubmit: (value: string) => void
  layout?: 'stacked' | 'inline'
  labelColor?: string
  onKey?: (input: string, key: any, value: string) => boolean | void
  isActive?: boolean
  valueSegments?: { text: string; color?: string }[]
}

export function TextInput({
  label,
  placeholder,
  value: initialValue = '',
  onChange,
  onSubmit,
  layout = 'stacked',
  labelColor,
  onKey,
  isActive = true,
  valueSegments
}: TextInputProps) {
  const [value, setValue] = useState(initialValue)

  useEffect(() => {
    setValue((current) => (current === initialValue ? current : initialValue))
  }, [initialValue])

  const updateValue = (next: string | ((current: string) => string)) => {
    setValue((current) => {
      const updated = typeof next === 'function' ? next(current) : next
      onChange?.(updated)
      return updated
    })
  }

  const deleteLastWord = (text: string) => text.replace(/\s*\S+\s*$/, '')

  useInput((input, key) => {
    if (onKey?.(input, key, value)) {
      return
    }
    if (key.return) {
      onSubmit(value)
      updateValue('')
      return
    }
    if (key.ctrl && input === 'u') {
      updateValue('')
      return
    }
    if (key.meta && (key.backspace || key.delete)) {
      updateValue('')
      return
    }
    if ((key.ctrl) && (key.backspace || key.delete)) {
      updateValue(deleteLastWord)
      return
    }
    if ((key as any).alt && (key.backspace || key.delete)) {
      updateValue(deleteLastWord)
      return
    }
    if (key.ctrl && input === 'w') {
      updateValue(deleteLastWord)
      return
    }
    if (key.backspace || key.delete) {
      updateValue((current) => current.slice(0, -1))
      return
    }
    if (input && !key.ctrl && !key.meta) {
      updateValue((current) => current + input)
    }
  }, { isActive })

  const cursor = <Text color="#ffffff">▌</Text>
  const placeholderNode = !value && placeholder
    ? <Text color={theme.secondary}> {placeholder}</Text>
    : null
  const segments = valueSegments?.length
    ? valueSegments
    : [{ text: value || '', color: theme.primary }]

  if (layout === 'inline') {
    return (
      <Box>
        <Text color={labelColor ?? theme.secondary}>{label} </Text>
        {segments.map((segment, index) => (
          <Text key={index} color={segment.color ?? theme.primary}>{segment.text}</Text>
        ))}
        {cursor}
        {placeholderNode}
      </Box>
    )
  }

  return (
    <Box flexDirection="column">
      <Text color={labelColor ?? theme.primary}>{label}</Text>
      <Text>
        {segments.map((segment, index) => (
          <Text key={index} color={segment.color ?? theme.primary}>{segment.text}</Text>
        ))}
        {cursor}
        {placeholderNode}
      </Text>
    </Box>
  )
}
