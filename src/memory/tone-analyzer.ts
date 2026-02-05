import { sendMessageStream } from '../chat/provider.js'
import { writeToneProfile } from '../storage/tone.js'

const TONE_ANALYSIS_PROMPT = `You are a professional writing style analyst. Analyze the provided text sample and create a comprehensive writing style profile.

Your analysis should cover these dimensions:

## 1. Vocabulary & Diction
- Word complexity level (simple, moderate, advanced, technical)
- Vocabulary preferences (concrete vs abstract, literal vs figurative)
- Domain-specific terminology
- Unique word choices or phrases

## 2. Sentence Structure
- Average sentence length
- Sentence variety (simple, compound, complex)
- Use of subordinate clauses
- Parallel structure patterns

## 3. Punctuation Style
- Comma usage patterns (Oxford comma, minimal, liberal)
- Em dashes, en dashes, hyphens
- Semicolon and colon preferences
- Ellipses and parenthetical usage

## 4. Paragraph Organization
- Paragraph length preferences
- Topic sentence patterns
- Transition usage
- Logical flow style

## 5. Formality Level
- Formal, semi-formal, casual, or conversational
- Use of contractions
- Addressing the reader (you, we, one)
- Professional vs personal tone

## 6. Rhetorical Devices
- Metaphors and similes
- Repetition patterns
- Questions (rhetorical or direct)
- Lists and enumeration

## 7. Emotional Tone
- Objective vs subjective
- Passionate, measured, neutral
- Humor, irony, sarcasm
- Empathy and connection

## 8. Pacing & Rhythm
- Writing cadence (fast, moderate, slow)
- Use of short bursts vs long explanations
- Reading flow and momentum
- Emphasis patterns

## 9. Voice Characteristics
- First person, second person, third person
- Active vs passive voice
- Direct vs indirect communication
- Assertiveness level

## 10. Content Style
- Example usage
- Data and evidence preferences
- Storytelling vs exposition
- Concrete details vs abstract concepts

Provide your analysis in markdown format with clear sections. Be specific and cite examples from the text when possible.

---

TEXT TO ANALYZE:

{{TEXT}}

---

Provide a detailed, structured analysis following the 10 dimensions above.`

export async function analyzeTone(textSample: string): Promise<string> {
  const prompt = TONE_ANALYSIS_PROMPT.replace('{{TEXT}}', textSample)

  let analysis = ''
  for await (const chunk of sendMessageStream(prompt, [], false)) {
    analysis += chunk
  }

  return analysis
}

export async function analyzeToneAndStore(textSample: string): Promise<string> {
  const analysis = await analyzeTone(textSample)

  await writeToneProfile(analysis)

  return analysis
}

export async function updateToneProfile(
  existingProfile: string,
  newTextSample: string
): Promise<string> {
  const newAnalysis = await analyzeTone(newTextSample)

  const mergePrompt = `You have an existing writing style profile and a new analysis. Merge them intelligently:

EXISTING PROFILE:
${existingProfile}

NEW ANALYSIS:
${newAnalysis}

Provide an updated profile that:
1. Incorporates new insights from the new analysis
2. Updates patterns that have changed
3. Adds new observed characteristics
4. Keeps consistent patterns from existing profile
5. Notes any contradictions or evolutions in style

Provide the merged profile in the same structured format.`

  let mergedProfile = ''
  for await (const chunk of sendMessageStream(mergePrompt, [], false)) {
    mergedProfile += chunk
  }

  await writeToneProfile(mergedProfile)

  return mergedProfile
}
