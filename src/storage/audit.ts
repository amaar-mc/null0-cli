import { appendFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { getAuditLogPath, getNull0Dir } from './paths.js'

export interface AuditEntry {
  timestamp: string
  action: string
  target: string
  detail: string
}

async function ensureAuditDir(): Promise<void> {
  const dir = getNull0Dir()
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
  }
}

export async function appendAuditEntry(entry: AuditEntry): Promise<void> {
  await ensureAuditDir()
  const line = JSON.stringify(entry)
  await appendFile(getAuditLogPath(), `${line}\n`)
}
