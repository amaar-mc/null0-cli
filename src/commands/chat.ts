import { Command } from 'commander'
import { render } from 'ink'
import React from 'react'
import { ChatREPL } from '../chat/repl.js'
import { existsSync } from 'fs'
import { getConfigPath } from '../storage/paths.js'
import { runSetupWizard } from '../ui/runSetupWizard.js'

export async function runChatUI(): Promise<void> {
  if (!existsSync(getConfigPath())) {
    console.clear()
    const result = await runSetupWizard()
    if (!result.completed) {
      console.log('Cancelled')
      return
    }
    console.clear()
  }

  // Enable synchronized output (DEC mode 2026) to eliminate flickering
  process.stdout.write('\x1b[?2026h')

  const { waitUntilExit } = render(React.createElement(ChatREPL), {
    patchConsole: false,
    exitOnCtrlC: true
  })

  try {
    await waitUntilExit()
  } finally {
    // Disable synchronized output when exiting
    process.stdout.write('\x1b[?2026l')
  }
}

export const chatCommand = new Command('chat')
  .description('Start interactive chat with your AI clone')
  .alias('c')
  .action(runChatUI)
