import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../storage/files.js', () => ({
  readMarkdownFile: vi.fn().mockResolvedValue('')
}))

vi.mock('../../storage/paths.js', () => ({
  getPersonaPath: () => '/mock/.null0/persona.md',
  getSkillsPath: () => '/mock/.null0/skills.md',
  getPreferencesPath: () => '/mock/.null0/preferences.md',
  getHobbiesPath: () => '/mock/.null0/hobbies.md',
  getNull0Dir: () => '/mock/.null0',
  getTonePath: () => '/mock/.null0/tone.md',
  getSafeguardsPath: () => '/mock/.null0/safeguards.md',
  getDecisionsPath: () => '/mock/.null0/decisions.md',
  getGlobalKnowledgePath: () => '/mock/.null0/knowledge/global.md'
}))

vi.mock('../../auth/keychain.js', () => ({
  getGeminiKey: vi.fn().mockResolvedValue(null)
}))

import { readMarkdownFile } from '../../storage/files.js'
import { generateMindMap } from '../visualize.js'

describe('generateMindMap', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns empty graph when no context exists', async () => {
    vi.mocked(readMarkdownFile).mockResolvedValue('')
    const result = await generateMindMap()
    expect(result.nodes).toHaveLength(1)
    expect(result.nodes[0].id).toBe('root')
    expect(result.nodes[0].category).toBe('root')
    expect(result.edges).toHaveLength(0)
    expect(result.generatedAt).toBeTruthy()
  })

  it('uses fallback graph when Gemini key is missing', async () => {
    vi.mocked(readMarkdownFile).mockImplementation(async (path: string) => {
      if (path.includes('persona')) return '# About Me\n\n- Software engineer\n- Based in NYC\n'
      if (path.includes('skills')) return '# Skills\n\n- TypeScript\n- Python\n'
      return ''
    })

    const result = await generateMindMap()
    // Should have root + category nodes + item nodes
    expect(result.nodes.length).toBeGreaterThan(1)
    expect(result.edges.length).toBeGreaterThan(0)

    // Root node exists
    const root = result.nodes.find(n => n.id === 'root')
    expect(root).toBeDefined()
    expect(root?.category).toBe('root')

    // Category nodes connect to root
    const rootEdges = result.edges.filter(e => e.source === 'root')
    expect(rootEdges.length).toBeGreaterThan(0)

    // Item nodes exist under categories
    const itemNodes = result.nodes.filter(n => n.category === 'item')
    expect(itemNodes.length).toBeGreaterThan(0)
  })

  it('fallback graph extracts bullet points correctly', async () => {
    vi.mocked(readMarkdownFile).mockImplementation(async (path: string) => {
      if (path.includes('hobbies')) return '# Hobbies\n\n- Hiking\n- Chess\n- Reading sci-fi\n'
      return ''
    })

    const result = await generateMindMap()
    const hobbyItems = result.nodes.filter(n => n.id.startsWith('item-hobbies'))
    expect(hobbyItems).toHaveLength(3)
    expect(hobbyItems[0].label).toBe('Hiking')
    expect(hobbyItems[1].label).toBe('Chess')
    expect(hobbyItems[2].label).toBe('Reading sci-fi')
  })

  it('generatedAt is a valid ISO timestamp', async () => {
    vi.mocked(readMarkdownFile).mockResolvedValue('')
    const result = await generateMindMap()
    const parsed = new Date(result.generatedAt)
    expect(isNaN(parsed.getTime())).toBe(false)
  })

  it('fallback limits items to 6 per category', async () => {
    const manyItems = Array.from({ length: 10 }, (_, i) => `- Item ${i}`).join('\n')
    vi.mocked(readMarkdownFile).mockImplementation(async (path: string) => {
      if (path.includes('persona')) return `# About Me\n\n${manyItems}\n`
      return ''
    })

    const result = await generateMindMap()
    const personaItems = result.nodes.filter(n => n.id.startsWith('item-persona'))
    expect(personaItems).toHaveLength(6)
  })
})
