import { Command } from 'commander'
import { readConfig } from '../storage/index.js'

export const statusCommand = new Command('status')
  .description('Show current config and persona summary')
  .action(async () => {
    const config = await readConfig()
    console.log(`Provider: ${config.provider}`)
    console.log(`Model: ${config.model}`)
  })
