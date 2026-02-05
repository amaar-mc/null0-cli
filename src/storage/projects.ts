import { existsSync } from 'fs'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { getNull0Dir, getProjectsPath } from './paths.js'
import { readConfig, writeConfig } from './files.js'

export interface Project {
  id: string
  name: string
  goal: string
  rootDir: string
  createdAt: string
  updatedAt: string
}

async function ensureProjectsDir(): Promise<void> {
  const dir = getNull0Dir()
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
  }
}

export async function readProjects(): Promise<Project[]> {
  try {
    const content = await readFile(getProjectsPath(), 'utf-8')
    const parsed = JSON.parse(content) as Project[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export async function writeProjects(projects: Project[]): Promise<void> {
  await ensureProjectsDir()
  await writeFile(getProjectsPath(), JSON.stringify(projects, null, 2))
}

export async function addProject(project: Project): Promise<void> {
  const projects = await readProjects()
  projects.push(project)
  await writeProjects(projects)
}

export async function removeProjectById(projectId: string): Promise<boolean> {
  const projects = await readProjects()
  const next = projects.filter((project) => project.id !== projectId)
  if (next.length === projects.length) return false
  await writeProjects(next)
  return true
}

export async function findProjectByName(name: string): Promise<Project | null> {
  const projects = await readProjects()
  const target = name.trim().toLowerCase()
  return projects.find((project) => project.name.toLowerCase() === target) ?? null
}

export async function getProjectById(id: string): Promise<Project | null> {
  const projects = await readProjects()
  return projects.find((project) => project.id === id) ?? null
}

export async function getActiveProject(): Promise<Project | null> {
  const config = await readConfig()
  if (!config.activeProjectId) return null
  return await getProjectById(config.activeProjectId)
}

export async function setActiveProject(projectId: string | null): Promise<void> {
  const config = await readConfig()
  await writeConfig({ ...config, activeProjectId: projectId ?? undefined })
}
