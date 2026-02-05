import { Command } from 'commander'
import { render } from 'ink'
import React from 'react'
import { addMemory, isInProject } from '../memory/index.js'
import { RememberInput } from '../ui/screens/RememberInput.js'

export const rememberCommand = new Command('remember')
  .description('Add something to your knowledge bank')
  .argument('[text...]', 'What to remember')
  .option('-g, --global', 'Force global memory (even if in a project)')
  .option('-p, --project', 'Force project memory')
  .action(async (textArgs: string[], options: { global?: boolean; project?: boolean }) => {
    const text = textArgs.join(' ').trim()

    if (!text) {
      const { waitUntilExit } = render(
        React.createElement(RememberInput, {
          onComplete: async (inputText: string, useProject: boolean) => {
            await addMemory(inputText, useProject)
            console.log(`\n✓ Remembered ${useProject ? 'in project' : 'globally'}`)
            console.log(`  "${inputText}"`)
            process.exit(0)
          },
          onCancel: () => {
            console.log('Cancelled')
            process.exit(0)
          }
        })
      )
      await waitUntilExit()
      return
    }

    const inProject = options.project || (isInProject() && !options.global)
    await addMemory(text, inProject)

    if (inProject) {
      console.log(`✓ Remembered in project memory`)
    } else {
      console.log(`✓ Remembered globally`)
    }
    console.log(`  "${text}"`)
  })
