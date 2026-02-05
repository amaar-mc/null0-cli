import { Command } from 'commander'
import { existsSync, rmSync } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import { deleteCredential } from '../auth/keychain.js'
import { readConfig } from '../storage/files.js'
import { spawn } from 'child_process'

const NULL0_DIR = join(homedir(), '.null0')

export const uninstallCommand = new Command('uninstall')
  .description('Completely remove null0 and all data')
  .option('--yes', 'Skip confirmation prompt')
  .action(async (options) => {
    console.log('\n🗑️  null0 Uninstall\n')

    // Check if null0 directory exists
    if (!existsSync(NULL0_DIR)) {
      console.log('✓ null0 is not installed (no ~/.null0 directory found)')
      return
    }

    // Warning
    console.log('This will remove:')
    console.log('  • All null0 configuration files (~/.null0/)')
    console.log('  • All stored memories and context')
    console.log('  • All project configurations')
    console.log('  • Credentials from system keychain')
    console.log('\n⚠️  This action cannot be undone!\n')

    if (!options.yes) {
      console.log('Run with --yes flag to confirm: null0 uninstall --yes')
      console.log('Or use: npm uninstall -g null0 (keeps your data)')
      return
    }

    try {
      // Remove credentials from keychain
      console.log('🔐 Removing credentials from keychain...')
      try {
        const config = await readConfig()
        await deleteCredential(config.provider, 'api-key')
        await deleteCredential(config.provider, 'oauth-token')
        await deleteCredential('gemini', 'api-key')
        await deleteCredential('claude', 'api-key')
        await deleteCredential('claude', 'oauth-token')
        await deleteCredential('codex', 'api-key')
        await deleteCredential('codex', 'oauth-token')
        console.log('✓ Credentials removed\n')
      } catch (error: any) {
        console.log('⚠️  Could not remove all credentials (may not exist)\n')
      }

      // Remove ~/.null0 directory
      console.log('📁 Removing ~/.null0 directory...')
      rmSync(NULL0_DIR, { recursive: true, force: true })
      console.log('✓ Directory removed\n')

      console.log('✓ null0 has been uninstalled successfully')
      console.log('\nTo remove the npm package: npm uninstall -g null0')
      console.log('To reinstall: npm install -g null0\n')

    } catch (error: any) {
      console.error('\n❌ Error during uninstall:', error.message)
      if (process.env.NULL0_DEBUG === 'true') {
        console.error('\nERROR [UNINSTALL_FAILED]:', {
          message: error.message,
          code: error.code,
          stack: error.stack
        })
      }
      process.exit(1)
    }
  })
