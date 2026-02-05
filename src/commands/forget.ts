import { Command } from 'commander'
import { removeMemory, isInProject } from '../memory/index.js'

export const forgetCommand = new Command('forget')
  .description('Remove something from your knowledge bank')
  .argument('<text>', 'Text to search for and remove (fuzzy match)')
  .option('-g, --global', 'Force global memory (even if in a project)')
  .action(async (text: string, options: { global?: boolean }) => {
    const inProject = isInProject() && !options.global

    const removed = await removeMemory(text, inProject)

    if (removed) {
      if (inProject) {
        console.log(`✓ Removed from project memory`)
      } else {
        console.log(`✓ Removed from global memory`)
      }
      console.log(`  Matches for: "${text}"`)
    } else {
      console.log(`✗ No matching memories found`)
      console.log(`  Searched for: "${text}"`)
    }
  })
