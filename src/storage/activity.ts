import { readFile, writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { getNull0Dir } from './paths.js'
import { join } from 'path'

export interface DailyActivity {
  date: string
  memories: number
}

export interface ActivityData {
  activities: DailyActivity[]
}

function getActivityPath(): string {
  return join(getNull0Dir(), 'activity.json')
}

async function ensureActivityDir(): Promise<void> {
  const dir = getNull0Dir()
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
  }
}

export async function readActivity(): Promise<ActivityData> {
  try {
    const content = await readFile(getActivityPath(), 'utf-8')
    return JSON.parse(content)
  } catch {
    return { activities: [] }
  }
}

export async function writeActivity(data: ActivityData): Promise<void> {
  await ensureActivityDir()
  await writeFile(getActivityPath(), JSON.stringify(data, null, 2))
}

export async function trackMemoryActivity(): Promise<void> {
  const today = new Date().toISOString().split('T')[0]
  const data = await readActivity()

  const existingIndex = data.activities.findIndex(a => a.date === today)
  if (existingIndex >= 0) {
    data.activities[existingIndex].memories += 1
  } else {
    data.activities.push({ date: today, memories: 1 })
  }

  await writeActivity(data)
}

export async function getActivityGrid(weeks: number = 12): Promise<DailyActivity[]> {
  const data = await readActivity()
  const endDate = new Date()
  const startDate = new Date()
  startDate.setDate(startDate.getDate() - (weeks * 7))

  const grid: DailyActivity[] = []
  const current = new Date(startDate)

  while (current <= endDate) {
    const dateStr = current.toISOString().split('T')[0]
    const activity = data.activities.find(a => a.date === dateStr)
    grid.push({
      date: dateStr,
      memories: activity?.memories ?? 0
    })
    current.setDate(current.getDate() + 1)
  }

  return grid
}

export async function getCurrentStreak(): Promise<number> {
  const data = await readActivity()
  if (data.activities.length === 0) return 0

  const sorted = [...data.activities].sort((a, b) => b.date.localeCompare(a.date))
  let streak = 0
  let checkDate = new Date()

  for (let i = 0; i < sorted.length; i++) {
    const dateStr = checkDate.toISOString().split('T')[0]
    const activity = sorted.find(a => a.date === dateStr)

    if (!activity || activity.memories === 0) {
      break
    }

    streak++
    checkDate.setDate(checkDate.getDate() - 1)
  }

  return streak
}
