import { Command } from 'commander'
import { readConfig } from '../storage/files.js'
import { deleteCredential } from '../auth/keychain.js'
import { logoutClaude, logoutCodex } from '../auth/automated-oauth.js'

export const logoutCommand = new Command('logout')
  .description('Log out of the current AI provider')
  .argument('[provider]', 'claude | codex | gemini')
  .action(async (providerArg?: string) => {
    const config = await readConfig()
    const provider = (providerArg || config.provider || '').toLowerCase()
    const validProviders = ['claude', 'codex', 'gemini']

    if (!validProviders.includes(provider)) {
      console.log('Usage: null0 logout [provider]')
      console.log('Providers: claude, codex, gemini')
      process.exit(1)
    }

    let deleted = false
    try {
      if (provider === 'claude') {
        const oauthDeleted = await logoutClaude()
        const tokenDeleted = await deleteCredential('claude', 'oauth-token')
        const keyDeleted = await deleteCredential('claude', 'api-key')
        deleted = oauthDeleted || tokenDeleted || keyDeleted
      } else if (provider === 'codex') {
        const oauthDeleted = await logoutCodex()
        const tokenDeleted = await deleteCredential('codex', 'oauth-token')
        const keyDeleted = await deleteCredential('codex', 'api-key')
        deleted = oauthDeleted || tokenDeleted || keyDeleted
      } else if (provider === 'gemini') {
        deleted = await deleteCredential('gemini', 'api-key')
      } else {
        console.log(`Unknown provider: ${provider}`)
        process.exit(1)
      }

      if (deleted) {
        console.log(`✓ Logged out of ${provider}`)
        console.log('Run `null0 init` to authenticate again.')
      } else {
        console.log(`No credentials found for ${provider}`)
      }
    } catch (error: any) {
      console.error(`Failed to logout: ${error.message}`)
      process.exit(1)
    }
  })
