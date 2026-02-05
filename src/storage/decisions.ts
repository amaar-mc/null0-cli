import { readMarkdownFile, writeMarkdownFile } from './files.js'
import { getDecisionsPath } from './paths.js'

export interface DecisionTrainingEntry {
  question: string
  answer: string
  category: string
  timestamp: string
}

export async function readDecisions(): Promise<string> {
  try {
    return await readMarkdownFile(getDecisionsPath())
  } catch {
    return ''
  }
}

export async function writeDecisions(content: string): Promise<void> {
  await writeMarkdownFile(getDecisionsPath(), content)
}

export async function addDecisionTraining(entry: DecisionTrainingEntry): Promise<void> {
  const existing = await readDecisions()

  const newEntry = `## ${entry.category} - ${new Date(entry.timestamp).toLocaleDateString()}

**Question**: ${entry.question}

**Answer**: ${entry.answer}

---
`

  const updated = existing ? `${existing}\n${newEntry}` : newEntry
  await writeDecisions(updated)
}
