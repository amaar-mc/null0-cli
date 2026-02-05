import { Command } from 'commander'
import { readMarkdownFile } from '../storage/files.js'
import { getPersonaPath } from '../storage/paths.js'

export const personaCommand = new Command('persona')
  .description('View your persona')
  .action(async () => {
    try {
      const persona = await readMarkdownFile(getPersonaPath())
      console.log(persona)
    } catch (error: any) {
      console.error(`Error reading persona: ${error.message}`)
      process.exit(1)
    }
  })
