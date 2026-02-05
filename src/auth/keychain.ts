import keytar from 'keytar'

const SERVICE_PREFIX = 'dev.null0'

export async function storeCredential(
  service: string,
  account: string,
  value: string
): Promise<void> {
  await keytar.setPassword(`${SERVICE_PREFIX}.${service}`, account, value)
}

export async function getCredential(
  service: string,
  account: string
): Promise<string | null> {
  return keytar.getPassword(`${SERVICE_PREFIX}.${service}`, account)
}

export async function deleteCredential(
  service: string,
  account: string
): Promise<boolean> {
  return keytar.deletePassword(`${SERVICE_PREFIX}.${service}`, account)
}

// Provider-specific helpers
export const storeClaudeApiKey = (key: string) =>
  storeCredential('claude', 'api-key', key)

export const getClaudeApiKey = () =>
  getCredential('claude', 'api-key')

export const storeCodexApiKey = (key: string) =>
  storeCredential('codex', 'api-key', key)

export const getCodexApiKey = () =>
  getCredential('codex', 'api-key')

// Claude Code auth token storage (from `claude setup-token`)
export const storeClaudeToken = (token: string) =>
  storeCredential('claude', 'oauth-token', token)

export const getClaudeToken = () =>
  getCredential('claude', 'oauth-token')

export const storeGeminiKey = (key: string) =>
  storeCredential('gemini', 'api-key', key)

export const getGeminiKey = () =>
  getCredential('gemini', 'api-key')
