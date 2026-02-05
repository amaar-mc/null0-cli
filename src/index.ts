import { program } from 'commander'
import { existsSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import { initCommand, statusCommand, rememberCommand, forgetCommand, personaCommand, chatCommand, mcpCommand, logoutCommand, securityCommand, injectCommand, visualizeCommand, uninstallCommand } from './commands/index.js'

program
  .name('null0')
  .description('Your AI clone - personal context for AI agents')
  .version('0.1.0')

program.addCommand(initCommand)
program.addCommand(chatCommand)
program.addCommand(statusCommand)
program.addCommand(personaCommand)
program.addCommand(rememberCommand)
program.addCommand(forgetCommand)
program.addCommand(mcpCommand)
program.addCommand(logoutCommand)
program.addCommand(securityCommand)
program.addCommand(injectCommand)
program.addCommand(visualizeCommand)
program.addCommand(uninstallCommand)

// Auto-launch chat if no command provided and user is initialized
const isInitialized = () => {
  const configPath = join(homedir(), '.null0', 'config.json')
  return existsSync(configPath)
}

// If user runs bare `null0` with no arguments and is initialized, launch chat
if (process.argv.length === 2 && isInitialized()) {
  // Auto-launch chat
  process.argv.push('chat')
}

program.parse()
