import { describe, it, expect, afterEach } from 'vitest'
import { storeCredential, getCredential, deleteCredential } from '../keychain'

describe('keychain', () => {
  const testService = 'null0-test'
  const testAccount = 'test-token'

  afterEach(async () => {
    await deleteCredential(testService, testAccount)
  })

  it('stores and retrieves credential', async () => {
    await storeCredential(testService, testAccount, 'secret-value')
    const retrieved = await getCredential(testService, testAccount)
    expect(retrieved).toBe('secret-value')
  })

  it('returns null for non-existent credential', async () => {
    const result = await getCredential(testService, 'nonexistent')
    expect(result).toBeNull()
  })
})
