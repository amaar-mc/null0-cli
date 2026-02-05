import React from 'react'
import { Box, Text } from 'ink'
import { theme } from './theme.js'

const H1_COLOR = '#ff5f56'
const H2_COLOR = '#ff9f43'
const H3_COLOR = '#a855f7'

type Segment = { type: 'text' | 'bold' | 'italic' | 'code'; text: string }

function parseInline(text: string): Segment[] {
  const segments: Segment[] = []
  const pattern = /(\*\*(.+?)\*\*|`(.+?)`|\*(.+?)\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, match.index) })
    }
    if (match[2] !== undefined) {
      segments.push({ type: 'bold', text: match[2] })
    } else if (match[3] !== undefined) {
      segments.push({ type: 'code', text: match[3] })
    } else if (match[4] !== undefined) {
      segments.push({ type: 'italic', text: match[4] })
    }
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) })
  }

  return segments.length > 0 ? segments : [{ type: 'text', text }]
}

function InlineMarkdown({ text }: { text: string }) {
  const segments = parseInline(text)
  return (
    <>
      {segments.map((seg, i) => {
        switch (seg.type) {
          case 'bold':
            return <Text key={i} bold color={theme.primary}>{seg.text}</Text>
          case 'italic':
            return <Text key={i} color={theme.secondary}>{seg.text}</Text>
          case 'code':
            return <Text key={i} color={theme.secondary}>{seg.text}</Text>
          default:
            return <Text key={i} color={theme.primary}>{seg.text}</Text>
        }
      })}
    </>
  )
}

export function MarkdownText({ text }: { text: string }) {
  const lines = text.split('\n')
  const elements: React.ReactNode[] = []
  let inCodeBlock = false
  let codeLines: string[] = []
  let codeBlockKey = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    // Code block toggle
    if (line.trimStart().startsWith('```')) {
      if (inCodeBlock) {
        codeLines.forEach((cl, j) => {
          elements.push(<Text key={`cb-${codeBlockKey}-${j}`} color={theme.secondary}>{cl}</Text>)
        })
        codeLines = []
        inCodeBlock = false
      } else {
        inCodeBlock = true
        codeBlockKey = i
      }
      continue
    }

    if (inCodeBlock) {
      codeLines.push(line)
      continue
    }

    // Headings — check most specific first
    if (line.startsWith('### ')) {
      elements.push(<Text key={i} bold color={H3_COLOR}>{line.slice(4)}</Text>)
      continue
    }
    if (line.startsWith('## ')) {
      elements.push(<Text key={i} bold color={H2_COLOR}>{line.slice(3)}</Text>)
      continue
    }
    if (line.startsWith('# ')) {
      elements.push(<Text key={i} bold color={H1_COLOR}>{line.slice(2)}</Text>)
      continue
    }

    // Horizontal rule (before list check)
    if (/^[-*_]{3,}\s*$/.test(line.trim())) {
      elements.push(<Text key={i} color={theme.border}>{'─'.repeat(50)}</Text>)
      continue
    }

    // Blockquote
    if (line.startsWith('>')) {
      const content = line.replace(/^>\s?/, '')
      elements.push(<Text key={i} color={theme.secondary} dimColor>  │ {content}</Text>)
      continue
    }

    // Unordered list  (- or * or • followed by space)
    const ulMatch = line.match(/^(\s*)[-*•]\s(.*)$/)
    if (ulMatch) {
      elements.push(
        <Text key={i}>
          <Text color={theme.accent}>{ulMatch[1]}● </Text>
          <InlineMarkdown text={ulMatch[2]} />
        </Text>
      )
      continue
    }

    // Ordered list
    const olMatch = line.match(/^(\s*)(\d+)\.\s(.*)$/)
    if (olMatch) {
      elements.push(
        <Text key={i}>
          <Text color={theme.accent}>{olMatch[1]}{olMatch[2]}. </Text>
          <InlineMarkdown text={olMatch[3]} />
        </Text>
      )
      continue
    }

    // Empty line
    if (!line.trim()) {
      elements.push(<Text key={i}>{''}</Text>)
      continue
    }

    // Normal text with inline formatting
    elements.push(
      <Text key={i}>
        <InlineMarkdown text={line} />
      </Text>
    )
  }

  // Flush any unclosed code block (common during streaming)
  if (inCodeBlock && codeLines.length > 0) {
    codeLines.forEach((cl, j) => {
      elements.push(<Text key={`cb-${codeBlockKey}-end-${j}`} color={theme.secondary}>{cl}</Text>)
    })
  }

  return <Box flexDirection="column">{elements}</Box>
}
