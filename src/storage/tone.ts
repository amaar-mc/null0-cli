import { readMarkdownFile, writeMarkdownFile } from './files.js'
import { getTonePath } from './paths.js'

export interface ToneProfile {
  version: string
  lastUpdated: string
  analysisCount: number
  summary: string
  details: {
    vocabulary: string
    sentenceStructure: string
    punctuation: string
    formality: string
    emotiveLanguage: string
    rhetoricalDevices: string
    cadence: string
    paragraphStructure: string
  }
}

export async function readToneProfile(): Promise<string> {
  try {
    return await readMarkdownFile(getTonePath())
  } catch {
    return ''
  }
}

export async function writeToneProfile(content: string): Promise<void> {
  await writeMarkdownFile(getTonePath(), content)
}

export async function appendToneExample(example: string): Promise<void> {
  const existing = await readToneProfile()
  const updated = existing ? `${existing}\n\n---\n\n${example}` : example
  await writeToneProfile(updated)
}
