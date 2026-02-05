import { Command } from 'commander'
import { buildContext, copyToClipboard } from '../memory/index.js'

export const injectCommand = new Command('inject')
  .description('Output injectable context for AI agents')
  .option('-c, --copy', 'Copy to clipboard')
  .action(async (options: { copy?: boolean }) => {
    const context = await buildContext()

    if (options.copy) {
      await copyToClipboard(context)
      console.log('✓ Context copied to clipboard')
      console.log(`\nYou can now paste this into your AI coding agent.`)
    } else {
      console.log(context)
    }
  })
