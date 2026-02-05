import { chmod, stat } from 'fs/promises'
import { existsSync } from 'fs'
import {
  getPersonaPath,
  getSkillsPath,
  getPreferencesPath,
  getHobbiesPath,
  getTonePath,
  getSafeguardsPath,
  getDecisionsPath,
  getGlobalKnowledgePath,
  getConfigPath
} from './paths.js'

const SECURE_PERMISSIONS = 0o600

export function getSensitiveFiles(): string[] {
  return [
    getPersonaPath(),
    getSkillsPath(),
    getPreferencesPath(),
    getHobbiesPath(),
    getTonePath(),
    getSafeguardsPath(),
    getDecisionsPath(),
    getGlobalKnowledgePath(),
    getConfigPath()
  ]
}

export async function hasSecurePermissions(filePath: string): Promise<boolean> {
  try {
    if (!existsSync(filePath)) return true
    const stats = await stat(filePath)
    const mode = stats.mode & 0o777
    return mode === SECURE_PERMISSIONS
  } catch (error) {
    return false
  }
}

export async function setSecurePermissions(filePath: string): Promise<void> {
  if (existsSync(filePath)) {
    await chmod(filePath, SECURE_PERMISSIONS)
  }
}

export async function verifyAndFixPermissions(): Promise<string[]> {
  const fixed: string[] = []
  const sensitiveFiles = getSensitiveFiles()

  for (const filePath of sensitiveFiles) {
    if (!existsSync(filePath)) continue

    const isSecure = await hasSecurePermissions(filePath)
    if (!isSecure) {
      await setSecurePermissions(filePath)
      fixed.push(filePath)
    }
  }

  return fixed
}

export async function getPermissionsReport(): Promise<{ path: string; mode: string; secure: boolean }[]> {
  const report: { path: string; mode: string; secure: boolean }[] = []
  const sensitiveFiles = getSensitiveFiles()

  for (const filePath of sensitiveFiles) {
    if (!existsSync(filePath)) {
      report.push({
        path: filePath,
        mode: 'N/A (file does not exist)',
        secure: true
      })
      continue
    }

    try {
      const stats = await stat(filePath)
      const mode = stats.mode & 0o777
      const modeStr = mode.toString(8).padStart(4, '0')
      const secure = mode === SECURE_PERMISSIONS

      report.push({
        path: filePath,
        mode: modeStr,
        secure
      })
    } catch (error) {
      report.push({
        path: filePath,
        mode: 'ERROR',
        secure: false
      })
    }
  }

  return report
}
