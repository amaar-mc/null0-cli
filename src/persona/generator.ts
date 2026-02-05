import { SetupData } from '../ui/screens/SetupWizard.js'
import { writeMarkdownFile, writeConfig } from '../storage/files.js'
import { getPersonaPath, getSkillsPath, getPreferencesPath, getHobbiesPath } from '../storage/paths.js'
import { optimizeProfileMarkdown } from './optimizer.js'

export async function generatePersonaFiles(data: SetupData): Promise<void> {
  // Generate raw drafts
  const personaDraft = `# ${data.name}

## Overview
${data.role}. Currently focused on ${data.currentProject}.

## Communication Style
- ${data.responseLength === 'concise' ? 'Concise and direct' : data.responseLength === 'balanced' ? 'Balanced detail' : 'Comprehensive explanations'}
- ${data.tone === 'formal' ? 'Formal, professional language' : data.tone === 'casual' ? 'Casual, conversational tone' : 'Technical, precise language'}
${data.petPeeves.includes('Using emojis') ? '- No emojis' : ''}

## Working Style
- ${data.codeComments === 'minimal' ? 'Minimal code comments — code should be self-documenting' : data.codeComments === 'moderate' ? 'Moderate code comments for key sections' : 'Verbose code comments with detailed explanations'}
- Uses ${data.frameworks.join(', ')}

## Pet Peeves
${data.petPeeves.map(p => `- ${p}`).join('\n')}

## Current Focus
${data.currentProject}
`

  // Generate skills.md
  const skillsDraft = `# Technical Skills

## Languages
${data.languages.map(l => `- ${l}`).join('\n')}

## Frameworks
${data.frameworks.map(f => `- ${f}`).join('\n')}

## Tools
${data.tools.map(t => `- ${t}`).join('\n')}
`

  // Generate preferences.md
  const preferencesDraft = `# Preferences

## Code Style
- ${data.codeComments === 'minimal' ? 'Minimal comments' : data.codeComments === 'moderate' ? 'Moderate comments' : 'Verbose comments'}
- Descriptive variable names over comments
- Small, focused functions

## AI Interactions
- Length: ${data.responseLength.charAt(0).toUpperCase() + data.responseLength.slice(1)}
- Tone: ${data.tone.charAt(0).toUpperCase() + data.tone.slice(1)}
${data.petPeeves.includes('Not showing code directly') ? '- Show code directly, don\'t ask first' : ''}
${data.petPeeves.includes('Adding unnecessary comments to code') ? '- Don\'t add TODOs or placeholder comments' : ''}
`

  const [persona, skills, preferences] = await Promise.all([
    optimizeProfileMarkdown('persona', 'set', personaDraft, ''),
    optimizeProfileMarkdown('skills', 'set', skillsDraft, ''),
    optimizeProfileMarkdown('preferences', 'set', preferencesDraft, '')
  ])

  await writeMarkdownFile(getPersonaPath(), persona)
  await writeMarkdownFile(getSkillsPath(), skills)
  await writeMarkdownFile(getPreferencesPath(), preferences)
  await writeMarkdownFile(getHobbiesPath(), '')

  // Save config
  await writeConfig({
    version: '1.0.0',
    provider: data.provider,
    model: data.model,
    theme: 'dark',
    daemon: {
      enabled: true,
      reminderCheckInterval: 60000
    },
    context: {
      maxTokens: 2000,
      includeSkills: true,
      includePreferences: true,
      includeKnowledge: true
    }
  })
}
