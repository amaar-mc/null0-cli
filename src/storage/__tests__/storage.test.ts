import { describe, it, expect } from 'vitest'
import { getNull0Dir, getConfigPath, getPersonaPath } from '../paths'
import { ensureNull0Dir } from '../files'
import { homedir } from 'os'
import { join } from 'path'
import { existsSync } from 'fs'

describe('paths', () => {
  it('returns ~/.null0 as base directory', () => {
    expect(getNull0Dir()).toBe(join(homedir(), '.null0'))
  })

  it('returns config.json path', () => {
    expect(getConfigPath()).toBe(join(homedir(), '.null0', 'config.json'))
  })

  it('returns persona.md path', () => {
    expect(getPersonaPath()).toBe(join(homedir(), '.null0', 'persona.md'))
  })
})

describe('files', () => {
  it('creates ~/.null0 directory if not exists', async () => {
    await ensureNull0Dir()
    expect(existsSync(getNull0Dir())).toBe(true)
  })
})
