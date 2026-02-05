import { Command } from 'commander'
import { render } from 'ink'
import React from 'react'
import { ProjectWizard } from '../ui/screens/ProjectWizard.js'
import { runSetupWizard } from '../ui/runSetupWizard.js'
import { runChatUI } from './chat.js'

export const initCommand = new Command('init')
  .description('First-time setup wizard')
  .argument('[path]', 'Initialize project context in directory')
  .option('--no-chat', 'Exit after setup instead of launching chat')
  .action(async (path?: string, options?: { chat?: boolean }) => {
    // Clear terminal before starting to prevent UI duplication
    console.clear()

    if (path === '.') {
      // Initialize project in current directory
      const { waitUntilExit } = render(
        React.createElement(ProjectWizard, {
          onComplete: (project) => {
            console.log(`\n✓ Project "${project.name}" created`)
            console.log(`  Location: ${project.rootDir}/.null0/`)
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

    const result = await runSetupWizard()
    if (!result.completed) {
      console.log('Cancelled')
      process.exit(0)
    }

    if (options?.chat !== false) {
      await runChatUI()
    }
  })
