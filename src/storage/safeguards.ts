import { readMarkdownFile, writeMarkdownFile } from './files.js'
import { getSafeguardsPath } from './paths.js'

export async function readSafeguards(): Promise<string> {
  try {
    return await readMarkdownFile(getSafeguardsPath())
  } catch {
    return ''
  }
}

export async function writeSafeguards(content: string): Promise<void> {
  await writeMarkdownFile(getSafeguardsPath(), content)
}

export async function addSafeguard(safeguard: string): Promise<void> {
  const existing = await readSafeguards()
  const items = existing ? existing.split('\n').filter(line => line.startsWith('- ')) : []
  const newItem = `- ${safeguard}`

  // Avoid duplicates
  if (!items.includes(newItem)) {
    items.push(newItem)
    await writeSafeguards(items.join('\n'))
  }
}

export async function removeSafeguard(safeguard: string): Promise<boolean> {
  const existing = await readSafeguards()
  const items = existing.split('\n').filter(line => line.startsWith('- '))
  const targetItem = `- ${safeguard}`
  const filtered = items.filter(item => item !== targetItem && !item.toLowerCase().includes(safeguard.toLowerCase()))

  if (filtered.length < items.length) {
    await writeSafeguards(filtered.join('\n'))
    return true
  }
  return false
}
