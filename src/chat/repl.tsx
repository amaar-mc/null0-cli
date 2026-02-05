import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Box, Text, useInput } from 'ink'
import Spinner from 'ink-spinner'
import { TextInput } from '../ui/components/index.js'
import { ProjectWizard } from '../ui/screens/ProjectWizard.js'
import { GenerateWizard } from '../ui/screens/GenerateWizard.js'
import { TrainWizard } from '../ui/screens/TrainWizard.js'
import { TrainModeSelector } from '../ui/screens/TrainModeSelector.js'
import { DecisionTrainingWizard } from '../ui/screens/DecisionTrainingWizard.js'
import { sendMessageStream } from './provider.js'
import { listThemes, setTheme, theme, symbols } from '../ui/theme.js'
import { MarkdownText } from '../ui/markdown.js'
import { getContextSnapshot, type ContextSnapshot, type ContextSource } from '../memory/inject.js'
import { listChatSummaries, readChatSession, saveChatSession, type ChatSession, type ChatSummary } from '../storage/chats.js'
import { readConfig, readMarkdownFile, writeConfig, writeMarkdownFile } from '../storage/files.js'
import { randomUUID } from 'crypto'
import { addMemory, getMemories, removeMemory } from '../memory/memory.js'
import { getGlobalKnowledgePath, getHobbiesPath, getPersonaPath, getPreferencesPath, getSkillsPath, getProjectContextPath } from '../storage/paths.js'
import { appendAuditEntry } from '../storage/audit.js'
import { listModelValues, modelsByProvider, type Provider } from '../models.js'
import { addProject, findProjectByName, getActiveProject, readProjects, removeProjectById, setActiveProject, type Project } from '../storage/projects.js'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { dirname, resolve } from 'path'
import { deleteCredential, storeGeminiKey, getGeminiKey } from '../auth/keychain.js'
import { isClaudeLoggedIn, isCodexLoggedIn, logoutClaude, logoutCodex, loginClaude, loginCodex, ensureClaudeLogin, ensureCodexLogin } from '../auth/automated-oauth.js'
import { optimizeProfileMarkdown, type ProfileKind } from '../persona/optimizer.js'

interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface SlashCommand {
  name: string
  usage: string
  description: string
}

interface SlashSuggestion {
  kind: 'command' | 'param'
  value: string
  label: string
  description?: string
  usage?: string
}

interface SlashState {
  mode: 'command' | 'param'
  command: string
  suggestions: SlashSuggestion[]
  activeParam: string
  paramIndex: number
}

interface ChatPickerState {
  open: boolean
  chats: ChatPickerItem[]
  index: number
}

interface ChatPickerItem extends ChatSummary {
  projectName?: string
  projectRoot?: string
}

interface ProjectSummary {
  project: Project
  chats: ChatSummary[]
}

interface ContextWizardState {
  active: boolean
  step: number
  purpose: string
  capture: string
  relevant: string
  appDescription: string
  docContent: string
  docSource: string
  outputPath: string
}

interface ProjectWizardState {
  active: boolean
  step: number
  name: string
  goal: string
}

interface LoginPickerState {
  open: boolean
  options: { label: string; value: string; available: boolean }[]
  index: number
  status: 'idle' | 'authenticating' | 'apikey'
  apiKeyInput: string
}

interface AvailableProviders {
  claude: boolean
  codex: boolean
  gemini: boolean
}

const ASCII_ART = [
  '                    $$\\ $$\\  $$$$$$\\  ',
  '                    $$ |$$ |$$$ __$$\\ ',
  '$$$$$$$\\  $$\\   $$\\ $$ |$$ |$$$$\\ $$ |',
  '$$  __$$\\ $$ |  $$ |$$ |$$ |$$\\$$\\$$ |',
  '$$ |  $$ |$$ |  $$ |$$ |$$ |$$ \\$$$$ |',
  '$$ |  $$ |$$ |  $$ |$$ |$$ |$$ |\\$$$ |',
  '$$ |  $$ |\\$$$$$$  |$$ |$$ |\\$$$$$$  /',
  '\\__|  \\__| \\______/ \\__|\\__| \\______/ '
]

const SLASH_COMMANDS: SlashCommand[] = [
  { name: 'help', usage: '/help', description: 'Show all slash commands' },
  { name: 'remember', usage: '/remember <text>', description: 'Save to global memory' },
  { name: 'remember', usage: '/remember --project <text>', description: 'Save to project memory' },
  { name: 'remember', usage: '/remember --global <text>', description: 'Save to global memory' },
  { name: 'forget', usage: '/forget <text>', description: 'Remove from global memory' },
  { name: 'forget', usage: '/forget --project <text>', description: 'Remove from project memory' },
  { name: 'forget', usage: '/forget --global <text>', description: 'Remove from global memory' },
  { name: 'list', usage: '/list [--project]', description: 'List memory entries' },
  { name: 'list', usage: '/list --global', description: 'List global memory entries' },
  { name: 'persona', usage: '/persona show|set|append <text>', description: 'View or update persona' },
  { name: 'skills', usage: '/skills show|set|append <text>', description: 'View or update skills' },
  { name: 'preferences', usage: '/preferences show|set|append <text>', description: 'View or update preferences' },
  { name: 'hobbies', usage: '/hobbies show|set|append <text>', description: 'View or update hobbies' },
  { name: 'generate', usage: '/generate', description: 'Generate AI-curated context for project or global' },
  { name: 'projects', usage: '/projects [list|new|use|remove]', description: 'Manage projects' },
  { name: 'model', usage: '/model <model-name>', description: 'Set the active model' },
  { name: 'theme', usage: '/theme <name|list>', description: 'Switch theme palette' },
  { name: 'login', usage: '/login', description: 'Log in to an AI provider' },
  { name: 'logout', usage: '/logout [provider]', description: 'Log out of a provider' },
  { name: 'chats', usage: '/chats', description: 'Browse and resume saved chats' },
  { name: 'new', usage: '/new', description: 'Start a fresh chat session' },
  { name: 'clear', usage: '/clear', description: 'Clear the current chat and start new' },
  { name: 'context', usage: '/context', description: 'View current context usage' },
  { name: 'comprehensive', usage: '/comprehensive', description: 'View all context files' },
  { name: 'train', usage: '/train', description: 'Train writing style and tone or decision-making' },
  { name: 'safeguards', usage: '/safeguards <text>', description: 'Add personal boundaries and no-nos' },
  { name: 'decision', usage: '/decision <question>', description: 'Get decision advice as your AI clone' },
  { name: 'clone', usage: '/clone', description: 'Enter AI clone mode - chat as your digital twin' },
  { name: 'exit', usage: '/exit', description: 'Exit clone mode and return to normal chat' }
]

const COMMAND_NAMES = new Set(SLASH_COMMANDS.map(cmd => cmd.name))

function formatCount(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${value}`
}

function formatDate(value: string): string {
  const date = new Date(value)
  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const AI_INDICATOR = '●'

function getUsageColor(usage: number): string {
  if (usage >= 0.8) return theme.error
  if (usage >= 0.6) return theme.warning
  return theme.success
}

function ProgressBar({ used, total, width = 24 }: { used: number; total: number; width?: number }) {
  const safeTotal = total > 0 ? total : 1
  const ratio = Math.min(1, used / safeTotal)
  const filled = Math.round(ratio * width)
  const color = getUsageColor(ratio)

  return (
    <Text>
      <Text color={color}>{'█'.repeat(filled)}</Text>
      <Text color={theme.border}>{'░'.repeat(Math.max(0, width - filled))}</Text>
    </Text>
  )
}

function SourceLine({ source }: { source: ContextSource }) {
  const dotColor = source.loaded ? theme.success : theme.error
  return (
    <Box>
      <Text color={dotColor}>●</Text>
      <Text color={theme.primary}> {source.label}</Text>
      <Text color={theme.secondary}> · {source.loaded ? `${formatCount(source.chars)} chars` : 'missing'}</Text>
    </Box>
  )
}

const Dashboard = React.memo(function Dashboard({
  snapshot,
  recentChats,
  isStreaming,
  projectSummaries,
  activeProject,
  themeName: _themeName,
  isCloneMode
}: {
  snapshot: ContextSnapshot | null
  recentChats: ChatSummary[]
  isStreaming: boolean
  projectSummaries: ProjectSummary[]
  activeProject: Project | null
  themeName: string
  isCloneMode?: boolean
}) {
  // In clone mode, show simplified dashboard
  if (isCloneMode) {
    return (
      <Box
        flexDirection="column"
        borderStyle="round"
        borderColor={theme.border}
        paddingX={2}
        paddingY={1}
        marginBottom={0}
      >
        {ASCII_ART.map((line, index) => (
          <Text key={index} color={theme.success}>{line}</Text>
        ))}
        <Text color={theme.success} bold>Your Personal AI Clone</Text>
        <Box marginTop={1}>
          <Text color={theme.secondary}>Type /exit to return to normal chat</Text>
        </Box>
      </Box>
    )
  }

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={theme.border}
      paddingX={2}
      paddingY={1}
      marginBottom={0}
    >
      {ASCII_ART.map((line, index) => (
        <Text key={index} color="#ffffff">{line}</Text>
      ))}
      <Text color="#666">Your AI Clone</Text>

      <Box marginTop={1} flexDirection="row" gap={4}>
        <Box flexDirection="column" width={32}>
          <Text bold color={theme.primary}>Context</Text>
          {snapshot?.maxTokens ? (
            <>
              <Text color={theme.secondary}>
                ~{formatCount(snapshot.tokenEstimate)} / {formatCount(snapshot.maxTokens)} tokens · {((snapshot.tokenEstimate / snapshot.maxTokens) * 100).toFixed(1)}%
              </Text>
              <ProgressBar used={snapshot.tokenEstimate} total={snapshot.maxTokens} />
            </>
          ) : (
            <Text color={theme.secondary}>~{formatCount(snapshot?.tokenEstimate ?? 0)} tokens</Text>
          )}
          <Box marginTop={1} flexDirection="column">
            <Text bold color={theme.primary}>Model</Text>
            <Text color={theme.secondary}>{snapshot?.model || 'Loading...'}</Text>
          </Box>
          <Box marginTop={1} flexDirection="column">
            <Text bold color={theme.primary}>Provider</Text>
            <Text color={theme.secondary}>{snapshot?.provider || 'Loading...'}</Text>
          </Box>
          <Box marginTop={1} flexDirection="column">
            <Text bold color={theme.primary}>Status</Text>
            <Text color={isStreaming ? theme.warning : theme.success}>
              {isStreaming ? 'Generating response…' : 'Idle'}
            </Text>
          </Box>
        </Box>
        <Box flexDirection="column" width={34}>
          <Text bold color={theme.primary}>Loaded Files</Text>
          {snapshot?.sources.filter(s => s.loaded).map((source) => (
            <SourceLine key={source.path} source={source} />
          ))}
          {!snapshot && (
            <Text color={theme.secondary}>Loading context sources...</Text>
          )}
          <Box marginTop={1} flexDirection="column">
            <Text bold color={theme.primary}>Projects</Text>
            {projectSummaries.length === 0 && (
              <Text color={theme.secondary}>No projects yet.</Text>
            )}
            {projectSummaries.map((summary) => (
              <Box key={summary.project.id} flexDirection="column" marginTop={1}>
                <Text color={summary.project.id === activeProject?.id ? theme.success : theme.secondary}>
                  {summary.project.id === activeProject?.id ? symbols.pointer : ' '} {summary.project.name}
                </Text>
                <Text color={theme.secondary}>{summary.project.rootDir}</Text>
                {summary.chats.length === 0 && (
                  <Text color={theme.secondary}>  No chats yet.</Text>
                )}
                {summary.chats.map((chat) => (
                  <Box key={chat.id} flexDirection="column" marginTop={1} paddingLeft={2}>
                    <Text color={theme.secondary}>
                      {formatDate(chat.updatedAt)} · {chat.model}
                    </Text>
                    <Text color={theme.primary}>{chat.preview}</Text>
                  </Box>
                ))}
              </Box>
            ))}
          </Box>
          <Box marginTop={1} flexDirection="column">
            <Text bold color={theme.primary}>Recent Chats</Text>
            {recentChats.length === 0 && (
              <Text color={theme.secondary}>No saved chats yet.</Text>
            )}
            {recentChats.map((chat) => (
              <Box key={chat.id} flexDirection="column">
                <Text color={theme.secondary}>
                  {formatDate(chat.updatedAt)} · {chat.model}
                </Text>
                <Text color={theme.primary}>{chat.preview}</Text>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
  )
}, (prev, next) => {
  return prev.snapshot === next.snapshot &&
         prev.recentChats === next.recentChats &&
         prev.isStreaming === next.isStreaming &&
         prev.projectSummaries === next.projectSummaries &&
         prev.activeProject === next.activeProject &&
         prev.themeName === next.themeName
})

const MessageList = React.memo(function MessageList({
  messages,
  isStreaming,
  streamingContent,
  themeName: _themeName
}: {
  messages: Message[]
  isStreaming: boolean
  streamingContent: string
  themeName: string
}) {
  // Viewport: keep total dynamic output within terminal height so Ink's
  // cursor-up ANSI sequences never exceed the visible area (which causes
  // the dashboard to duplicate / shift down on every re-render).
  const termRows = process.stdout.rows || 40
  const HEADER_LINES = 2   // compact header when messages exist
  const FOOTER_LINES = 5   // input box + project line + potential spinner

  // Long streaming responses: only show the tail so output stays bounded.
  const MAX_STREAM_LINES = Math.max(termRows - HEADER_LINES - FOOTER_LINES - 5, 10)
  let displayStreamContent = streamingContent
  if (isStreaming && streamingContent) {
    const lines = streamingContent.split('\n')
    if (lines.length > MAX_STREAM_LINES) {
      displayStreamContent = lines.slice(-MAX_STREAM_LINES).join('\n')
    }
  }
  const streamingLineCount = isStreaming && displayStreamContent
    ? displayStreamContent.split('\n').length + 2
    : 0

  // Slide a window over completed messages from the bottom, filling
  // whatever space remains after the streaming message.
  const availableMsgLines = Math.max(
    termRows - HEADER_LINES - FOOTER_LINES - streamingLineCount, 5
  )
  let usedMsgLines = 0
  let startIdx = messages.length
  for (let i = messages.length - 1; i >= 0; i--) {
    const msgLines = messages[i].content.split('\n').length + 1
    if (usedMsgLines + msgLines > availableMsgLines && startIdx < messages.length) break
    usedMsgLines += msgLines
    startIdx = i
  }

  return (
    <Box flexDirection="column" marginBottom={0} marginTop={0}>
      {startIdx > 0 && (
        <Text color={theme.secondary} dimColor>  ↑ {startIdx} older message{startIdx !== 1 ? 's' : ''}</Text>
      )}
      {messages.slice(startIdx).map((msg, i) => {
        const absIdx = startIdx + i
        return msg.role === 'user' ? (
          <Box
            key={absIdx}
            marginBottom={1}
            paddingX={2}
            paddingY={0}
            backgroundColor={theme.userBackground}
          >
            <Text color={theme.userText}>{msg.content}</Text>
          </Box>
        ) : (
          <Box key={absIdx} marginBottom={1} flexDirection="row">
            <Text color={theme.secondary}>{AI_INDICATOR}  </Text>
            <Box flexGrow={1}>
              <MarkdownText text={msg.content} />
            </Box>
          </Box>
        )
      })}
      {isStreaming && displayStreamContent && (
        <Box marginBottom={0} flexDirection="row">
          <Text color={theme.secondary}>{AI_INDICATOR}  </Text>
          <Box flexGrow={1}>
            <MarkdownText text={displayStreamContent} />
          </Box>
        </Box>
      )}
    </Box>
  )
}, (prev, next) => {
  return prev.messages === next.messages &&
         prev.isStreaming === next.isStreaming &&
         prev.streamingContent === next.streamingContent
})

const ChatPicker = React.memo(function ChatPicker({
  state,
  themeName: _themeName
}: {
  state: ChatPickerState
  themeName: string
}) {
  if (!state.open) return null

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={theme.border}
      paddingX={2}
      paddingY={1}
      marginBottom={0}
    >
      <Text color={theme.primary} bold>Saved Chats</Text>
      {state.chats.length === 0 && (
        <Text color={theme.secondary}>No saved chats yet.</Text>
      )}
      {state.chats.map((chat, index) => {
        const isSelected = index === state.index
        return (
          <Box key={chat.id} flexDirection="column" marginTop={1}>
            <Text color={isSelected ? theme.success : theme.secondary}>
              {isSelected ? symbols.pointer : ' '} {formatDate(chat.updatedAt)} · {chat.model}
            </Text>
            {chat.projectName && (
              <Text color={theme.secondary}>
                {chat.projectName}
              </Text>
            )}
            <Text color={isSelected ? theme.primary : theme.secondary}>{chat.preview}</Text>
          </Box>
        )
      })}
      <Box marginTop={1}>
        <Text color={theme.secondary}>↑/↓ navigate • enter open • esc cancel</Text>
      </Box>
    </Box>
  )
}, (prev, next) => {
  return prev.state.open === next.state.open &&
         prev.state.chats === next.state.chats &&
         prev.state.index === next.state.index &&
         prev.themeName === next.themeName
})

async function updateFile(path: string, mode: 'set' | 'append', value: string): Promise<void> {
  if (mode === 'set') {
    await writeMarkdownFile(path, value)
    await appendAuditEntry({
      timestamp: new Date().toISOString(),
      action: 'update',
      target: path,
      detail: `set: ${value.slice(0, 200)}`
    })
    import('../memory/cognee.js').then(({ cogneeAdd }) => {
      cogneeAdd(value).catch(() => {})
    }).catch(() => {})
    return
  }

  const existing = await readMarkdownFile(path)
  const next = existing ? `${existing.trimEnd()}\n${value}` : value
  await writeMarkdownFile(path, next)
  await appendAuditEntry({
    timestamp: new Date().toISOString(),
    action: 'update',
    target: path,
    detail: `append: ${value.slice(0, 200)}`
  })
  import('../memory/cognee.js').then(({ cogneeAdd }) => {
    cogneeAdd(value).catch(() => {})
  }).catch(() => {})
}

const PROFILE_LABELS = new Set(['persona', 'skills', 'preferences', 'hobbies'])

async function updateProfileFile(
  label: ProfileKind,
  path: string,
  mode: 'set' | 'append',
  value: string
): Promise<void> {
  const existing = mode === 'append' ? await readMarkdownFile(path) : ''
  const optimized = await optimizeProfileMarkdown(label, mode, value, existing)
  await writeMarkdownFile(path, optimized)
  await appendAuditEntry({
    timestamp: new Date().toISOString(),
    action: 'update',
    target: path,
    detail: `ai-${mode}: ${value.slice(0, 200)}`
  })
  import('../memory/cognee.js').then(({ cogneeAdd }) => {
    const note = `[${label}] ${value}`
    cogneeAdd(note).catch(() => {})
  }).catch(() => {})
}

async function handleFileCommand(
  label: string,
  path: string,
  action: string | undefined,
  value: string
): Promise<string> {
  const fileName = path.replace(process.env.HOME || '', '~')

  if (!action || action === 'show') {
    const content = await readMarkdownFile(path)
    if (!content.trim()) {
      return `${label} is empty.\nFile: ${fileName}`
    }
    return `Showing: ${fileName}\n\n${content}`
  }

  if (action === 'set' || action === 'append') {
    if (!value.trim()) {
      return `Usage: /${label} ${action} <text>`
    }
    if (PROFILE_LABELS.has(label)) {
      try {
        await updateProfileFile(label as ProfileKind, path, action, value)
        return `${label} updated (${action}, AI-optimized).\nFile: ${fileName}`
      } catch (error: any) {
        return `Failed to update ${label}: ${error?.message || 'Unknown error'}`
      }
    }

    await updateFile(path, action, value)
    return `${label} updated (${action}).\nFile: ${fileName}`
  }

  return `Unknown action "${action}". Use /${label} show|set|append.`
}

async function handleSlashCommand(
  input: string,
  activeProject: Project | null,
  loggedInProviders?: AvailableProviders,
  checkProvidersCallback?: () => Promise<void>,
  isCloneMode?: boolean
): Promise<string> {
  const raw = input.trim().slice(1)
  if (!raw) {
    return 'Usage: /list for commands.'
  }

  const [command, ...rest] = raw.split(' ')
  const args = rest.filter(Boolean)
  const argText = args.join(' ').trim()

  switch (command) {
    case 'help': {
      return [
        'Slash commands:',
        '/help',
        '/remember <text>',
        '/remember --project <text>',
        '/forget <text>',
        '/forget --project <text>',
        '/list [--project]',
        '/persona show|set|append <text>',
        '/skills show|set|append <text>',
        '/preferences show|set|append <text>',
        '/hobbies show|set|append <text>',
        '/generate',
        '/projects [list|new|use|remove]',
        '/model <model-name>',
        '/theme <name|list>',
        '/login',
        '/logout <provider>',
        '/chats',
        '/new',
        '/clear',
        '/context',
        '/comprehensive',
        '/train',
        '/safeguards <text>',
        '/decision <question>',
        '/clone',
        '/exit'
      ].join('\n')
    }
    case 'list': {
      const wantsProject = args.includes('project') || args.includes('--project')
      const wantsGlobal = args.includes('global') || args.includes('--global')
      const useProject = wantsProject || (!wantsGlobal && Boolean(activeProject))
      if (useProject && !activeProject) {
        return 'No active project. Use /projects new or /projects use.'
      }
      const fileLocation = useProject
        ? `${activeProject!.rootDir}/.null0/memory.md`
        : '~/.null0/knowledge/global.md'
      const memories = await getMemories(useProject, activeProject?.rootDir)
      if (!memories.trim()) {
        return `No ${useProject ? 'project' : 'global'} memories yet. Try /remember <text>.\nFile: ${fileLocation}`
      }
      return `Showing: ${fileLocation}\n\n${memories}`
    }
    case 'remember': {
      const wantsProject = args[0] === '--project' || args[0] === 'project'
      const wantsGlobal = args[0] === '--global' || args[0] === 'global'
      const useProject = wantsProject || (!wantsGlobal && Boolean(activeProject))
      const memoryText = (wantsProject || wantsGlobal) ? args.slice(1).join(' ').trim() : argText
      if (!memoryText) {
        return 'Usage: /remember <text> (or /remember --project|--global <text>)'
      }
      if (useProject && !activeProject) {
        return 'No active project. Use /projects new or /projects use.'
      }
      await addMemory(memoryText, useProject, activeProject?.rootDir)
      return `Saved to ${useProject ? 'project' : 'global'} memory.`
    }
    case 'forget': {
      const wantsProject = args[0] === '--project' || args[0] === 'project'
      const wantsGlobal = args[0] === '--global' || args[0] === 'global'
      const useProject = wantsProject || (!wantsGlobal && Boolean(activeProject))
      const memoryText = (wantsProject || wantsGlobal) ? args.slice(1).join(' ').trim() : argText
      if (!memoryText) {
        return 'Usage: /forget <text> (or /forget --project|--global <text>)'
      }
      if (useProject && !activeProject) {
        return 'No active project. Use /projects new or /projects use.'
      }
      const removed = await removeMemory(memoryText, useProject, activeProject?.rootDir)
      return removed
        ? `Removed from ${useProject ? 'project' : 'global'} memory.`
        : `No matches found in ${useProject ? 'project' : 'global'} memory.`
    }
    case 'persona':
      return handleFileCommand('persona', getPersonaPath(), args[0], args.slice(1).join(' '))
    case 'skills':
      return handleFileCommand('skills', getSkillsPath(), args[0], args.slice(1).join(' '))
    case 'preferences':
      return handleFileCommand('preferences', getPreferencesPath(), args[0], args.slice(1).join(' '))
    case 'hobbies':
      return handleFileCommand('hobbies', getHobbiesPath(), args[0], args.slice(1).join(' '))
    case 'projects': {
      const action = args[0]
      if (!action || action === 'new') {
        return 'Project wizard started. Please enter the project name.'
      }
      if (action === 'list') {
        const projects = await readProjects()
        if (projects.length === 0) return 'No projects yet. Use /projects new to create one.'
        return projects.map((project) => `- ${project.name} (${project.rootDir})`).join('\n')
      }
      if (action === 'use') {
        const name = args.slice(1).join(' ').trim()
        if (!name) return 'Usage: /projects use <name>'
        const project = await findProjectByName(name)
        if (!project) return `Project "${name}" not found.`
        await setActiveProject(project.id)
        return `Active project set to ${project.name}.`
      }
      if (action === 'remove') {
        const name = args.slice(1).join(' ').trim()
        if (!name) return 'Usage: /projects remove <name>'
        const project = await findProjectByName(name)
        if (!project) return `Project "${name}" not found.`
        await removeProjectById(project.id)
        if (activeProject?.id === project.id) {
          await setActiveProject(null)
        }
        return `Removed project ${project.name}.`
      }
      return 'Usage: /projects [list|new|use|remove]'
    }
    case 'model': {
      if (!argText) {
        return 'Usage: /model <model-name>'
      }
      const config = await readConfig()

      // Gather models from all logged-in providers
      const providers: Provider[] = []
      if (loggedInProviders) {
        if (loggedInProviders.claude) providers.push('claude')
        if (loggedInProviders.codex) providers.push('codex')
        if (loggedInProviders.gemini) providers.push('gemini')
      }
      // Fallback to current provider
      if (providers.length === 0) {
        providers.push(config.provider as Provider)
      }

      const normalized = argText.toLowerCase()
      let matchedModel: string | null = null
      let matchedProvider: Provider | null = null

      for (const p of providers) {
        const allowed = listModelValues(p)
        const match = allowed.find((value) => value.toLowerCase() === normalized)
        if (match) {
          matchedModel = match
          matchedProvider = p
          break
        }
      }

      if (!matchedModel || !matchedProvider) {
        const allModels = providers.flatMap(p => listModelValues(p))
        return `Unknown model "${argText}". Available: ${allModels.join(', ')}`
      }

      // Update both model and provider
      const updated = { ...config, model: matchedModel, provider: matchedProvider }
      await writeConfig(updated)
      return `Model set to ${matchedModel} (${matchedProvider}).`
    }
    case 'theme': {
      if (!argText || argText === 'list') {
        return `Themes: ${listThemes().join(', ')}`
      }
      const themes = listThemes()
      if (!themes.includes(argText)) {
        return `Unknown theme "${argText}". Use /theme list.`
      }
      const config = await readConfig()
      await writeConfig({ ...config, theme: argText })
      setTheme(argText)
      return `Theme set to ${argText}.`
    }
    case 'login': {
      // Return special marker to trigger login picker
      return '__LOGIN_PICKER__'
    }
    case 'logout': {
      // If specific provider given, logout that one. Otherwise show options.
      const targetProvider = argText?.toLowerCase()
      const validProviders = ['claude', 'codex', 'gemini']

      if (!targetProvider || !validProviders.includes(targetProvider)) {
        return 'Usage: /logout <provider>\nProviders: claude, codex, gemini'
      }

      try {
        let success = false
        if (targetProvider === 'claude') {
          success = await logoutClaude()
          await deleteCredential('claude', 'oauth-token')
          await deleteCredential('claude', 'api-key')
        } else if (targetProvider === 'codex') {
          success = await logoutCodex()
          await deleteCredential('codex', 'oauth-token')
          await deleteCredential('codex', 'api-key')
        } else if (targetProvider === 'gemini') {
          success = await deleteCredential('gemini', 'api-key')
        }

        // Refresh available providers
        if (checkProvidersCallback) {
          await checkProvidersCallback()
        }

        if (success) {
          return `Logged out of ${targetProvider}. Use /login to authenticate again.`
        }
        return `Logged out of ${targetProvider}.`
      } catch (error: any) {
        return `Failed to logout: ${error.message}`
      }
    }
    case 'context': {
      const snapshot = await getContextSnapshot()
      const lines = ['Context Usage:']
      lines.push(`Total: ~${formatCount(snapshot.tokenEstimate)} tokens`)
      if (snapshot.maxTokens) {
        const percentage = ((snapshot.tokenEstimate / snapshot.maxTokens) * 100).toFixed(1)
        lines.push(`Limit: ${formatCount(snapshot.maxTokens)} tokens (${percentage}% used)`)
      }
      lines.push('')
      lines.push('Sources:')
      for (const source of snapshot.sources) {
        lines.push(`  • ${source.label} (${source.path}) - ${source.chars} chars`)
      }
      return lines.join('\n')
    }
    case 'comprehensive': {
      const lines = ['=== Comprehensive Context View ===', '']

      // Persona
      const persona = await readMarkdownFile(getPersonaPath())
      lines.push('📋 PERSONA (~/.null0/persona.md)')
      lines.push('─'.repeat(50))
      lines.push(persona.trim() || '(empty)')
      lines.push('')

      // Skills
      const skills = await readMarkdownFile(getSkillsPath())
      lines.push('💻 SKILLS (~/.null0/skills.md)')
      lines.push('─'.repeat(50))
      lines.push(skills.trim() || '(empty)')
      lines.push('')

      // Preferences
      const preferences = await readMarkdownFile(getPreferencesPath())
      lines.push('⚙️  PREFERENCES (~/.null0/preferences.md)')
      lines.push('─'.repeat(50))
      lines.push(preferences.trim() || '(empty)')
      lines.push('')

      // Hobbies
      const hobbies = await readMarkdownFile(getHobbiesPath())
      lines.push('🎨 HOBBIES (~/.null0/hobbies.md)')
      lines.push('─'.repeat(50))
      lines.push(hobbies.trim() || '(empty)')
      lines.push('')

      // Global Memory
      const globalMemory = await readMarkdownFile(getGlobalKnowledgePath())
      lines.push('🧠 GLOBAL MEMORY (~/.null0/knowledge/global.md)')
      lines.push('─'.repeat(50))
      lines.push(globalMemory.trim() || '(empty)')

      return lines.join('\n')
    }
    case 'train': {
      // Open train wizard - handled in handleSubmit
      return '__TRAIN_WIZARD__'
    }
    case 'safeguards': {
      if (!argText) {
        // Show current safeguards
        const { readSafeguards } = await import('../storage/safeguards.js')
        const safeguards = await readSafeguards()
        if (!safeguards.trim()) {
          return 'No safeguards set yet. Use /safeguards <text> to add boundaries.'
        }
        return `Current safeguards:\n${safeguards}`
      }
      // Add safeguard
      const { addSafeguard } = await import('../storage/safeguards.js')
      await addSafeguard(argText)
      return `Added safeguard: "${argText}"`
    }
    case 'decision': {
      if (!argText) {
        return 'Usage: /decision <question>\nExample: /decision Should I accept this job offer?'
      }
      // Make decision using full context - handled in handleSubmit
      return `__DECISION__:${argText}`
    }
    case 'clone': {
      // Enter clone mode - handled in handleSubmit
      return '__CLONE_MODE__'
    }
    case 'exit': {
      // Exit clone mode - handled in handleSubmit
      if (isCloneMode) {
        return '__EXIT_CLONE__'
      }
      return 'Not in a special mode. Use /clone to enter clone mode.'
    }
    default:
      return `Unknown command "/${command}". Try /list for commands.`
  }
}

function isPersonalStatement(text: string): boolean {
  const lower = text.toLowerCase()
  return /\b(i am|i'm|my |i have|i use|i prefer|i like|i love|i enjoy|i can|i work|i know)\b/.test(lower)
}

function classifyPersonalInfo(text: string): 'preferences' | 'hobbies' | 'skills' | 'persona' | 'memory' | null {
  const lower = text.toLowerCase()
  if (/\b(prefer|please|avoid|do not|don't|no emojis|tone|style|format)\b/.test(lower)) {
    return 'preferences'
  }
  if (/\b(hobby|hobbies|free time|enjoy|love|like to|into|play)\b/.test(lower)) {
    return 'hobbies'
  }
  if (/\b(skills?|experience|i can|i use|i work with|i know|proficient)\b/.test(lower)) {
    return 'skills'
  }
  if (/\b(i am|i'm|my name|my role|my job|my age|my height|i live)\b/.test(lower)) {
    return 'persona'
  }
  return 'memory'
}

async function autoCategorizePersonalInfo(text: string): Promise<string | null> {
  if (!isPersonalStatement(text)) return null
  if (text.trim().endsWith('?')) return null

  const category = classifyPersonalInfo(text)
  if (!category) return null

  if (category === 'memory') {
    await addMemory(text, false)
    return 'Noted in global memory.'
  }

  const entry = `- ${text}`
  switch (category) {
    case 'persona':
      await handleFileCommand('persona', getPersonaPath(), 'append', entry)
      return 'Noted in persona.'
    case 'skills':
      await handleFileCommand('skills', getSkillsPath(), 'append', entry)
      return 'Noted in skills.'
    case 'preferences':
      await handleFileCommand('preferences', getPreferencesPath(), 'append', entry)
      return 'Noted in preferences.'
    case 'hobbies':
      await handleFileCommand('hobbies', getHobbiesPath(), 'append', entry)
      return 'Noted in hobbies.'
    default:
      return null
  }
}

function getParamSuggestions(
  command: string,
  paramIndex: number,
  query: string,
  provider: Provider,
  paramTokens: string[],
  projectNames: string[],
  loggedInProviders?: AvailableProviders
): SlashSuggestion[] {
  const normalized = query.toLowerCase()

  switch (command) {
    case 'model': {
      // Show models from all logged-in providers
      const providers: Provider[] = []
      if (loggedInProviders) {
        if (loggedInProviders.claude) providers.push('claude')
        if (loggedInProviders.codex) providers.push('codex')
        if (loggedInProviders.gemini) providers.push('gemini')
      }
      // Fallback to current provider if none are logged in
      if (providers.length === 0) {
        providers.push(provider)
      }

      const allModels = providers.flatMap(p =>
        modelsByProvider[p].map(m => ({ ...m, provider: p }))
      )
      const filtered = normalized.length > 0
        ? allModels.filter((model) => model.value.toLowerCase().includes(normalized))
        : allModels
      return filtered.map((model) => ({
        kind: 'param',
        value: model.value,
        label: model.value,
        description: `${model.description} (${model.provider})`
      }))
    }
    case 'logout': {
      if (paramIndex > 0) return []
      const providers = ['claude', 'codex', 'gemini']
      return providers
        .filter((p) => p.startsWith(normalized))
        .map((p) => ({
          kind: 'param',
          value: p,
          label: p,
          description: `Log out of ${p}`
        }))
    }
    case 'theme': {
      return listThemes()
        .filter((name) => name.toLowerCase().includes(normalized))
        .map((name) => ({
          kind: 'param',
          value: name,
          label: name,
          description: 'Theme palette'
        }))
    }
    case 'persona':
    case 'skills':
    case 'preferences':
    case 'hobbies': {
      if (paramIndex > 0) return []
      return ['show', 'set', 'append']
        .filter((action) => action.startsWith(normalized))
        .map((action) => ({
          kind: 'param',
          value: action,
          label: action,
          description: 'Action'
        }))
    }
    case 'remember':
    case 'forget':
    case 'list': {
      if (paramIndex > 0) return []
      const options = [
        { value: '--project', description: 'Use project memory' },
        { value: '--global', description: 'Use global memory' }
      ]
      return options
        .filter((option) => option.value.startsWith(normalized))
        .map((option) => ({
          kind: 'param',
          value: option.value,
          label: option.value,
          description: option.description
        }))
    }
    case 'generate': {
      if (paramIndex > 0) return []
      const value = 'context'
      return value.startsWith(normalized)
        ? [{
          kind: 'param',
          value,
          label: value,
          description: 'Generate a structured context file'
        }]
        : []
    }
    case 'projects': {
      if (paramIndex === 0) {
        const actions = ['list', 'new', 'use', 'remove']
        return actions
          .filter((action) => action.startsWith(normalized))
          .map((action) => ({
            kind: 'param',
            value: action,
            label: action,
            description: 'Project action'
          }))
      }
      const action = paramTokens[0]
      if (action === 'use' || action === 'remove') {
        return projectNames
          .filter((name) => name.toLowerCase().includes(normalized))
          .map((name) => ({
            kind: 'param',
            value: name,
            label: name,
            description: 'Project name'
          }))
      }
      return []
    }
    default:
      return []
  }
}

function getCommandHint(command: string, input: string): string | null {
  const matches = SLASH_COMMANDS.filter(cmd => cmd.name === command)
  if (matches.length === 0) return null
  if (input.includes('--project')) {
    const project = matches.find(cmd => cmd.usage.includes('--project'))
    if (project) {
      return `${project.usage} — ${project.description}`
    }
  }
  const primary = matches[0]
  const altUsage = matches.slice(1).map(cmd => cmd.usage)
  if (altUsage.length > 0) {
    return `${primary.usage} — ${primary.description} (alt: ${altUsage.join(' | ')})`
  }
  return `${primary.usage} — ${primary.description}`
}

function getSlashState(input: string, provider: Provider, projectNames: string[], loggedInProviders?: AvailableProviders): SlashState | null {
  if (!input.startsWith('/')) return null

  const raw = input.slice(1)
  const tokens = raw.split(' ')
  const commandPart = tokens[0]?.toLowerCase() ?? ''
  const isExactCommand = COMMAND_NAMES.has(commandPart)
  const hasTrailingSpace = raw.includes(' ')

  // Commands that don't require params - should execute immediately on Enter
  const noParamCommands = new Set(['help', 'login', 'chats', 'new', 'clear', 'context', 'comprehensive', 'generate'])

  // If it's a complete command that doesn't need params, don't show suggestions
  if (isExactCommand && noParamCommands.has(commandPart)) {
    return null // No slash state = command will execute directly
  }

  // If it's a complete command with trailing space, switch to param mode
  if (isExactCommand && hasTrailingSpace) {
    const paramTokens = tokens.slice(1)
    const paramIndex = Math.max(0, paramTokens.length - 1)
    const activeParam = paramTokens[paramIndex] ?? ''
    const paramSuggestions = getParamSuggestions(commandPart, paramIndex, activeParam, provider, paramTokens, projectNames, loggedInProviders)

    return {
      mode: 'param',
      command: commandPart,
      activeParam,
      paramIndex,
      suggestions: paramSuggestions
    }
  }

  // Still typing command - show command suggestions
  const uniqueCommands = Array.from(
    new Map(SLASH_COMMANDS.map(cmd => [cmd.name, cmd])).values()
  )
  const shouldFilter = commandPart.length > 0 && !isExactCommand
  const commandSuggestions = shouldFilter
    ? uniqueCommands.filter(cmd => cmd.name.startsWith(commandPart))
    : uniqueCommands

  return {
    mode: 'command',
    command: commandPart,
    activeParam: '',
    paramIndex: 0,
    suggestions: commandSuggestions.map((cmd) => ({
      kind: 'command',
      value: cmd.name,
      label: `/${cmd.name}`,
      description: cmd.description,
      usage: cmd.usage
    }))
  }

  const paramTokens = tokens.slice(1)
  const paramIndex = Math.max(0, paramTokens.length - 1)
  const activeParam = paramTokens[paramIndex] ?? ''
  const paramSuggestions = getParamSuggestions(commandPart, paramIndex, activeParam, provider, paramTokens, projectNames, loggedInProviders)

  return {
    mode: 'param',
    command: commandPart,
    activeParam,
    paramIndex,
    suggestions: paramSuggestions
  }
}

function buildInputSegments(value: string, isValidCommand: boolean): { text: string; color?: string }[] {
  if (!value.startsWith('/')) {
    return [{ text: value, color: theme.primary }]
  }

  const match = value.match(/^\/\S+/)
  if (!match) {
    return [{ text: value, color: theme.primary }]
  }

  const commandPart = match[0]
  const rest = value.slice(commandPart.length)

  // Only color the command part orange if it's a valid complete command
  const commandColor = isValidCommand ? theme.warning : theme.primary

  return [
    { text: commandPart, color: commandColor },
    { text: rest, color: theme.primary }
  ]
}

export function ChatREPL() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [streamingContent, setStreamingContent] = useState('')
  const streamAbortRef = useRef<AbortController | null>(null)
  const streamCancelledRef = useRef(false)
  const [snapshot, setSnapshot] = useState<ContextSnapshot | null>(null)
  const [recentChats, setRecentChats] = useState<ChatSummary[]>([])
  const [projectSummaries, setProjectSummaries] = useState<ProjectSummary[]>([])
  const [activeProject, setActiveProjectState] = useState<Project | null>(null)
  const [chatPicker, setChatPicker] = useState<ChatPickerState>({
    open: false,
    chats: [],
    index: 0
  })
  const [slashIndex, setSlashIndex] = useState(0)
  const sessionRef = useRef<ChatSession | null>(null)
  const [themeName, setThemeName] = useState('dark')
  const [contextWizard, setContextWizard] = useState<ContextWizardState | null>(null)
  const [projectWizard, setProjectWizard] = useState<ProjectWizardState | null>(null)
  const [showExitMessage, setShowExitMessage] = useState(true)
  const [loginPicker, setLoginPicker] = useState<LoginPickerState>({
    open: false,
    options: [],
    index: 0,
    status: 'idle',
    apiKeyInput: ''
  })
  const [availableProviders, setAvailableProviders] = useState<AvailableProviders>({
    claude: false,
    codex: false,
    gemini: false
  })
  const [showProjectWizard, setShowProjectWizard] = useState(false)
  const [showGenerateWizard, setShowGenerateWizard] = useState(false)
  const [trainWizardMode, setTrainWizardMode] = useState<'none' | 'selector' | 'tone' | 'decision'>('none')
  const [isCloneMode, setIsCloneMode] = useState(false)
  const [savedNormalMessages, setSavedNormalMessages] = useState<Message[]>([])
  const [userName, setUserName] = useState<string>('')
  const autoLoginAttempted = useRef(false)
  const subTerminalRef = useRef<{ sendLine: (t: string) => boolean; kill: () => void; isAlive: boolean } | null>(null)
  const subOutputRef = useRef('')

  useEffect(() => {
    void refreshSidebar()
    void loadTheme()
    void loadUserName()
    void checkProviders()
  }, [])

  useEffect(() => {
    const maybeAutoLogin = async () => {
      if (autoLoginAttempted.current) return
      autoLoginAttempted.current = true

      const config = await readConfig()
      if (config.provider === 'claude') {
        const loggedIn = await isClaudeLoggedIn()
        if (!loggedIn) {
          await startProviderLogin('claude')
        }
        return
      }

      if (config.provider === 'codex') {
        const loggedIn = await isCodexLoggedIn()
        if (!loggedIn) {
          await startProviderLogin('codex')
        }
        return
      }

      if (config.provider === 'gemini') {
        const geminiKey = await getGeminiKey()
        if (!geminiKey) {
          setLoginPicker({
            open: true,
            options: [{ label: 'Gemini (API Key)', value: 'gemini', available: true }],
            index: 0,
            status: 'apikey',
            apiKeyInput: ''
          })
        }
      }
    }

    void maybeAutoLogin()
  }, [])

  const checkProviders = async () => {
    const [claude, codex, geminiKey] = await Promise.all([
      isClaudeLoggedIn(),
      isCodexLoggedIn(),
      getGeminiKey()
    ])
    setAvailableProviders({
      claude,
      codex,
      gemini: geminiKey !== null
    })
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowExitMessage(false)
    }, 3000)
    return () => clearTimeout(timer)
  }, [])

  const refreshSidebar = async () => {
    const contextSnapshot = await getContextSnapshot()
    setSnapshot(contextSnapshot)
    const summaries = await listChatSummaries(1)
    setRecentChats(summaries)
    const projects = await readProjects()
    const summariesByProject = await Promise.all(
      projects.map(async (project) => ({
        project,
        chats: await listChatSummaries(2, project.rootDir)
      }))
    )
    setProjectSummaries(summariesByProject)
    const active = await getActiveProject()
    setActiveProjectState(active)
  }

  const loadTheme = async () => {
    const config = await readConfig()
    const nextTheme = config.theme ?? 'dark'
    setTheme(nextTheme)
    setThemeName(nextTheme)
  }

  const loadUserName = async () => {
    try {
      const persona = await readMarkdownFile(getPersonaPath())
      // Extract name from persona markdown (format: "# Name")
      const nameMatch = persona.match(/^#\s*(.+?)$/m)
      if (nameMatch) {
        setUserName(nameMatch[1].trim())
      }
    } catch {
      setUserName('User')
    }
  }

  const createSession = async (): Promise<ChatSession> => {
    const config = await readConfig()
    const now = new Date().toISOString()
    const project = activeProject ?? await getActiveProject()
    const session: ChatSession = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      provider: config.provider,
      model: config.model,
      projectId: project?.id,
      projectName: project?.name,
      projectRoot: project?.rootDir,
      messages: []
    }
    sessionRef.current = session
    await saveChatSession(session, session.projectRoot)
    return session
  }

  const ensureSession = async (): Promise<ChatSession> => {
    if (sessionRef.current) return sessionRef.current
    return await createSession()
  }

  const appendMessage = async (role: 'user' | 'assistant', content: string) => {
    const session = await ensureSession()
    const timestamp = new Date().toISOString()
    session.messages.push({ role, content, timestamp })
    session.updatedAt = timestamp
    await saveChatSession(session, session.projectRoot)
    // Don't refresh sidebar on every message - huge performance hit!
    // await refreshSidebar()
    setMessages(prev => [...prev, { role, content }])
  }

  const startNewChat = async () => {
    await createSession()
    setMessages([])
    setStreamingContent('')
    setIsStreaming(false)
    setInput('')
    await refreshSidebar()
  }

  const openChatPicker = async () => {
    const projects = await readProjects()
    const items: ChatPickerItem[] = []
    const globalChats = await listChatSummaries(6)
    items.push(...globalChats.map(chat => ({
      ...chat,
      projectName: 'Global',
      projectRoot: undefined
    })))
    for (const project of projects) {
      const projectChats = await listChatSummaries(6, project.rootDir)
      items.push(...projectChats.map(chat => ({
        ...chat,
        projectName: project.name,
        projectRoot: project.rootDir
      })))
    }
    items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    setChatPicker({
      open: true,
      chats: items.slice(0, 12),
      index: 0
    })
  }

  const closeChatPicker = () => {
    setChatPicker({
      open: false,
      chats: [],
      index: 0
    })
  }

  const openLoginPicker = async () => {
    // Check which providers are NOT logged in (those are the ones to show)
    const [claudeLoggedIn, codexLoggedIn, geminiKey] = await Promise.all([
      isClaudeLoggedIn(),
      isCodexLoggedIn(),
      getGeminiKey()
    ])

    const options = [
      { label: 'Claude Code', value: 'claude', available: !claudeLoggedIn },
      { label: 'Codex', value: 'codex', available: !codexLoggedIn },
      { label: 'Gemini (API Key)', value: 'gemini', available: geminiKey === null }
    ].filter(opt => opt.available)

    if (options.length === 0) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'You are already logged into all providers (Claude, Codex, Gemini).'
      }])
      setIsStreaming(false)
      return
    }

    setLoginPicker({
      open: true,
      options,
      index: 0,
      status: 'idle',
      apiKeyInput: ''
    })
    setIsStreaming(false)
  }

  const closeLoginPicker = () => {
    setLoginPicker({
      open: false,
      options: [],
      index: 0,
      status: 'idle',
      apiKeyInput: ''
    })
  }

  const startProviderLogin = async (provider: Provider) => {
    setLoginPicker({
      open: true,
      options: [
        {
          label: provider === 'claude' ? 'Claude Code' : 'Codex',
          value: provider,
          available: true
        }
      ],
      index: 0,
      status: provider === 'gemini' ? 'apikey' : 'authenticating',
      apiKeyInput: ''
    })

    if (provider !== 'gemini') {
      await handleLoginSelect(provider)
    }
  }

  const handleLoginSelect = async (provider: string) => {
    if (provider === 'gemini') {
      // Switch to API key input mode
      setLoginPicker(prev => ({ ...prev, status: 'apikey' }))
      return
    }

    // Show authenticating status in the login picker
    setLoginPicker(prev => ({ ...prev, status: 'authenticating' }))

    // Show message about authentication
    setMessages(prev => [...prev, {
      role: 'assistant',
      content: `Starting ${provider === 'claude' ? 'Claude Code' : 'Codex'} authentication... A browser window should open. Complete the login there.`
    }])

    try {
      let result
      if (provider === 'claude') {
        result = await ensureClaudeLogin({ quiet: true, verify: true })
      } else {
        result = await ensureCodexLogin({ quiet: true })
      }

      if (result.success) {
        // Update the current provider in config without clobbering an existing model
        const config = await readConfig()
        const defaultModel = provider === 'claude' ? 'claude-sonnet-4' : 'gpt-5.2-codex'
        const nextModel = config.provider === provider && config.model ? config.model : defaultModel
        await writeConfig({ ...config, provider: provider as Provider, model: nextModel })

        setMessages(prev => [...prev, {
          role: 'assistant',
          content: `Successfully logged in to ${provider === 'claude' ? 'Claude Code' : 'Codex'}! Now using ${defaultModel}.`
        }])

        await checkProviders()
        await refreshSidebar()
      } else {
        setMessages(prev => [...prev, {
          role: 'assistant',
          content: `Login failed: ${result.error}`
        }])
      }
    } catch (error: any) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `Login error: ${error.message}`
      }])
    } finally {
      closeLoginPicker()
    }
  }

  const handleGeminiApiKey = async (apiKey: string) => {
    if (!apiKey.trim()) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'API key cannot be empty.'
      }])
      closeLoginPicker()
      return
    }

    await storeGeminiKey(apiKey.trim())
    const config = await readConfig()
    await writeConfig({ ...config, provider: 'gemini', model: 'gemini-2.0-flash' })

    setMessages(prev => [...prev, {
      role: 'assistant',
      content: 'Gemini API key saved! Now using gemini-2.0-flash.'
    }])

    await checkProviders()
    await refreshSidebar()
    closeLoginPicker()
  }

  const loadChat = async (chatId: string, projectRoot?: string) => {
    const session = await readChatSession(chatId, projectRoot)
    if (!session) {
      closeChatPicker()
      return
    }
    session.projectRoot = projectRoot ?? session.projectRoot
    sessionRef.current = session
    setMessages(session.messages.map((msg) => ({ role: msg.role, content: msg.content })))
    setStreamingContent('')
    setIsStreaming(false)
    setInput('')
    await refreshSidebar()
    closeChatPicker()
  }

  const startContextWizard = async () => {
    setContextWizard({
      active: true,
      step: 0,
      purpose: '',
      capture: '',
      relevant: '',
      appDescription: '',
      docContent: '',
      docSource: '',
      outputPath: ''
    })
    await appendMessage('assistant', 'Context generator: What is the purpose of your goal?')
  }

  const readDocumentInput = async (inputText: string): Promise<{ content: string; source: string } | null> => {
    const trimmed = inputText.trim()
    const lowered = trimmed.toLowerCase()
    if (lowered === 'skip' || lowered === 'none') {
      return { content: '', source: '' }
    }
    const isFileRef = trimmed.startsWith('@') || lowered.startsWith('file:') || lowered.startsWith('path:')
    if (!isFileRef) {
      return { content: trimmed, source: '' }
    }
    const rawPath = trimmed.startsWith('@')
      ? trimmed.slice(1).trim()
      : trimmed.replace(/^file:/i, '').replace(/^path:/i, '').trim()
    if (!rawPath) {
      return null
    }
    const resolved = resolve(rawPath)
    const content = await readFile(resolved, 'utf-8')
    return { content, source: resolved }
  }

  const buildContextDocument = async (state: ContextWizardState): Promise<string> => {
    const config = await readConfig()
    const persona = await readMarkdownFile(getPersonaPath())
    const skills = await readMarkdownFile(getSkillsPath())
    const preferences = await readMarkdownFile(getPreferencesPath())
    const hobbies = await readMarkdownFile(getHobbiesPath())
    const globalMemories = await getMemories(false)
    const projectMemories = activeProject ? await getMemories(true, activeProject.rootDir) : ''
    const projectContext = activeProject ? await readMarkdownFile(getProjectContextPath(activeProject.rootDir)) : ''

    const sections: string[] = []
    sections.push('# Context Brief')
    sections.push('')
    sections.push('## Goal')
    sections.push(state.purpose || 'Not provided.')
    sections.push('')
    sections.push('## Context to Capture')
    sections.push(state.capture || 'Not provided.')
    sections.push('')
    sections.push('## Relevant Context')
    sections.push(state.relevant || 'Not provided.')
    sections.push('')
    sections.push('## App Description')
    sections.push(state.appDescription || 'Not provided.')
    sections.push('')
    sections.push('## Model')
    sections.push(`Provider: ${config.provider}`)
    sections.push(`Model: ${config.model}`)
    sections.push('')
    if (state.docContent) {
      sections.push('## Reference Material')
      if (state.docSource) {
        sections.push(`Source: ${state.docSource}`)
      }
      sections.push(state.docContent)
      sections.push('')
    }
    if (activeProject) {
      sections.push('## Active Project')
      sections.push(`Name: ${activeProject.name}`)
      sections.push(`Goal: ${activeProject.goal}`)
      sections.push(`Root: ${activeProject.rootDir}`)
      sections.push('')
      if (projectContext) {
        sections.push('## Project Context')
        sections.push(projectContext)
        sections.push('')
      }
      if (projectMemories) {
        sections.push('## Project Memory')
        sections.push(projectMemories)
        sections.push('')
      }
    }
    sections.push('## Persona')
    sections.push(persona || 'No persona configured.')
    sections.push('')
    sections.push('## Skills')
    sections.push(skills || 'No skills configured.')
    sections.push('')
    sections.push('## Preferences')
    sections.push(preferences || 'No preferences configured.')
    sections.push('')
    sections.push('## Hobbies')
    sections.push(hobbies || 'No hobbies configured.')
    sections.push('')
    sections.push('## Global Memory')
    sections.push(globalMemories || 'No global memories.')
    sections.push('')

    return sections.join('\n')
  }

  const finalizeContextWizard = async (state: ContextWizardState, outputPath: string) => {
    const resolved = resolve(outputPath)
    await mkdir(dirname(resolved), { recursive: true })
    const content = await buildContextDocument(state)
    await writeFile(resolved, content)
    await appendMessage('assistant', `Context document saved to ${resolved}.`)
    setContextWizard(null)
  }

  const handleContextWizardInput = async (text: string) => {
    if (!contextWizard) return
    const trimmed = text.trim()
    const nextState = { ...contextWizard }
    if (nextState.step === 0) {
      nextState.purpose = trimmed
      nextState.step = 1
      setContextWizard(nextState)
      await appendMessage('assistant', 'What context do you want to capture?')
      return
    }
    if (nextState.step === 1) {
      nextState.capture = trimmed
      nextState.step = 2
      setContextWizard(nextState)
      await appendMessage('assistant', 'What relevant context do you want to capture?')
      return
    }
    if (nextState.step === 2) {
      nextState.relevant = trimmed
      nextState.step = 3
      setContextWizard(nextState)
      await appendMessage('assistant', 'Describe the app you are building. Paste text, or reference a file with @/path/to/file (or type "skip").')
      return
    }
    if (nextState.step === 3) {
      try {
        const doc = await readDocumentInput(trimmed)
        if (!doc) {
          await appendMessage('assistant', 'Please provide a valid file path or paste text (or type "skip").')
          return
        }
        if (doc.source) {
          nextState.docContent = doc.content
          nextState.docSource = doc.source
        } else {
          nextState.appDescription = doc.content
        }
      } catch (error: any) {
        await appendMessage('assistant', `Could not read file. ${error.message}`)
        return
      }
      nextState.step = 4
      setContextWizard(nextState)
      await appendMessage('assistant', 'Where should I write the context file? (path, default: ./null0-context.md)')
      return
    }
    if (nextState.step === 4) {
      const outputPath = trimmed || './null0-context.md'
      nextState.outputPath = outputPath
      setContextWizard(nextState)
      await finalizeContextWizard(nextState, outputPath)
    }
  }

  const startProjectWizard = async () => {
    setProjectWizard({
      active: true,
      step: 0,
      name: '',
      goal: ''
    })
    await appendMessage('assistant', 'Project setup: What is the project name?')
  }

  const finalizeProjectWizard = async (state: ProjectWizardState) => {
    const name = state.name.trim()
    const goal = state.goal.trim()
    const rootDir = process.cwd() // Always use current directory
    if (!name) {
      await appendMessage('assistant', 'Project name is required. Try /projects again.')
      setProjectWizard(null)
      return
    }
    const existing = await findProjectByName(name)
    if (existing) {
      await appendMessage('assistant', `Project "${name}" already exists.`)
      setProjectWizard(null)
      return
    }
    const now = new Date().toISOString()
    const project: Project = {
      id: randomUUID(),
      name,
      goal: goal || 'No goal provided.',
      rootDir,
      createdAt: now,
      updatedAt: now
    }
    await addProject(project)
    const projectDir = resolve(project.rootDir, '.null0')
    await mkdir(resolve(projectDir, 'chats'), { recursive: true })
    const projectContextPath = resolve(projectDir, 'project.md')

    // Generate AI-curated project context
    try {
      await readFile(projectContextPath, 'utf-8')
      // File exists, don't overwrite
    } catch {
      // File doesn't exist, generate curated context
      const { curateProjectContext } = await import('../memory/ai-context.js')
      const persona = await readMarkdownFile(getPersonaPath())
      const skills = await readMarkdownFile(getSkillsPath())
      const preferences = await readMarkdownFile(getPreferencesPath())
      const hobbies = await readMarkdownFile(getHobbiesPath())
      const memories = await readMarkdownFile(getGlobalKnowledgePath())

      await appendMessage('assistant', 'Generating AI-curated project context...')

      const curatedContext = await curateProjectContext(project.goal, {
        persona,
        skills,
        preferences,
        hobbies,
        memories
      })

      await writeFile(projectContextPath, curatedContext)
    }
    await setActiveProject(project.id)
    setActiveProjectState(project)
    await refreshSidebar()
    await appendMessage('assistant', `Project "${project.name}" created and set active.`)
    setProjectWizard(null)
  }

  const handleProjectWizardInput = async (text: string) => {
    if (!projectWizard) return
    const trimmed = text.trim()
    const nextState = { ...projectWizard }
    if (nextState.step === 0) {
      nextState.name = trimmed
      nextState.step = 1
      setProjectWizard(nextState)
      await appendMessage('assistant', 'What is the goal of this project?')
      return
    }
    if (nextState.step === 1) {
      nextState.goal = trimmed
      setProjectWizard(nextState)
      await appendMessage('assistant', `Creating project in current directory: ${process.cwd()}`)
      await finalizeProjectWizard(nextState)
    }
  }

  useInput((input, key) => {
    if (!chatPicker.open) return
    if (key.upArrow) {
      setChatPicker((state) => ({
        ...state,
        index: state.chats.length === 0
          ? 0
          : (state.index > 0 ? state.index - 1 : state.chats.length - 1)
      }))
      return
    }
    if (key.downArrow) {
      setChatPicker((state) => ({
        ...state,
        index: state.chats.length === 0
          ? 0
          : (state.index < state.chats.length - 1 ? state.index + 1 : 0)
      }))
      return
    }
    if (key.return) {
      const selection = chatPicker.chats[chatPicker.index]
      if (selection) {
        void loadChat(selection.id, selection.projectRoot)
      } else {
        closeChatPicker()
      }
      return
    }
    if (key.escape) {
      closeChatPicker()
    }
  }, { isActive: chatPicker.open })

  useInput((_, key) => {
    if (chatPicker.open) return
    if (key.escape && isStreaming) {
      streamCancelledRef.current = true
      streamAbortRef.current?.abort()
      streamAbortRef.current = null
      setStreamingContent('')
      setIsStreaming(false)
      return
    }
    if (key.escape && input.startsWith('/')) {
      setInput('')
    }
  }, { isActive: !chatPicker.open })

  // Login picker input handling
  useInput((input, key) => {
    if (!loginPicker.open) return

    if (loginPicker.status === 'apikey') {
      // Handle API key input
      if (key.escape) {
        closeLoginPicker()
        return
      }
      if (key.return) {
        void handleGeminiApiKey(loginPicker.apiKeyInput)
        return
      }
      if (key.backspace || key.delete) {
        setLoginPicker(prev => ({
          ...prev,
          apiKeyInput: prev.apiKeyInput.slice(0, -1)
        }))
        return
      }
      if (input && !key.ctrl && !key.meta) {
        setLoginPicker(prev => ({
          ...prev,
          apiKeyInput: prev.apiKeyInput + input
        }))
      }
      return
    }

    if (loginPicker.status === 'authenticating') {
      // Can't do anything while authenticating
      return
    }

    if (key.upArrow) {
      setLoginPicker((state) => ({
        ...state,
        index: state.options.length === 0
          ? 0
          : (state.index > 0 ? state.index - 1 : state.options.length - 1)
      }))
      return
    }
    if (key.downArrow) {
      setLoginPicker((state) => ({
        ...state,
        index: state.options.length === 0
          ? 0
          : (state.index < state.options.length - 1 ? state.index + 1 : 0)
      }))
      return
    }
    if (key.return) {
      const selection = loginPicker.options[loginPicker.index]
      if (selection) {
        void handleLoginSelect(selection.value)
      } else {
        closeLoginPicker()
      }
      return
    }
    if (key.escape) {
      closeLoginPicker()
    }
  }, { isActive: loginPicker.open })

  const handleSubmit = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || isStreaming) return
    if (chatPicker.open) return

    // If typing a slash command and hovering over a suggestion, execute the hovered command
    if (text.startsWith('/')) {
      const commandName = trimmed.slice(1).split(' ')[0]?.toLowerCase()
      const isCompleteCommand = COMMAND_NAMES.has(commandName)

      // If there's a hovered suggestion in command mode, use that command instead
      if (!isCompleteCommand && slashState && slashState.mode === 'command' && slashSuggestions.length > 0) {
        const suggestion = slashSuggestions[slashIndex]
        if (suggestion && COMMAND_NAMES.has(suggestion.value)) {
          // Execute the hovered command
          const commandToExecute = `/${suggestion.value}`
          setInput('')
          // Re-call handleSubmit with the selected command
          await handleSubmit(commandToExecute)
          return
        }
      }
    }

    if (contextWizard?.active) {
      await appendMessage('user', text)
      await handleContextWizardInput(text)
      return
    }

    if (projectWizard?.active) {
      await appendMessage('user', text)
      await handleProjectWizardInput(text)
      return
    }

    if (trimmed.startsWith('/')) {
      // In clone mode, only allow /exit command
      if (isCloneMode && !trimmed.startsWith('/exit')) {
        const restrictedMessage: Message = {
          role: 'assistant',
          content: 'In clone mode, only /exit is available. Use /exit to return to normal chat.'
        }
        setMessages(prev => [...prev, restrictedMessage])
        setInput('')
        setIsStreaming(false)
        return
      }

      if (trimmed === '/chats') {
        await ensureSession()
        // await refreshSidebar()  // Don't refresh - causes lag
        await openChatPicker()
        setInput('')
        return
      }
      if (trimmed === '/new' || trimmed === '/clear') {
        await ensureSession()
        await startNewChat()
        return
      }
      if (trimmed.startsWith('/generate')) {
        setShowGenerateWizard(true)
        setInput('')
        return
      }
      if (trimmed.startsWith('/projects')) {
        const args = trimmed.split(' ').slice(1)
        const action = args[0]
        if (!action || action === 'new') {
          setShowProjectWizard(true)
          setInput('')
          return
        }
      }
    }

    // Add user message
    const userMessage: Message = { role: 'user', content: text }
    const timestamp = new Date().toISOString()
    const session = await ensureSession()
    session.messages.push({ role: 'user', content: text, timestamp })
    session.updatedAt = timestamp
    await saveChatSession(session, session.projectRoot)
    // await refreshSidebar()  // REMOVED: Causes 5-20 file ops per message!
    setMessages(prev => [...prev, userMessage])
    setInput('')
    setIsStreaming(true)
    setStreamingContent('')
    streamCancelledRef.current = false
    const streamController = new AbortController()
    streamAbortRef.current = streamController

    try {
      if (!text.trim().startsWith('/')) {
        const autoNote = await autoCategorizePersonalInfo(text)
        if (autoNote) {
          const noteMessage: Message = { role: 'assistant', content: autoNote }
          const noteTimestamp = new Date().toISOString()
          session.messages.push({ role: 'assistant', content: autoNote, timestamp: noteTimestamp })
          session.updatedAt = noteTimestamp
          await saveChatSession(session, session.projectRoot)
          // await refreshSidebar()  // REMOVED: Lag on every auto-note
          setMessages(prev => [...prev, noteMessage])
        }
      }

      if (text.trim().startsWith('/')) {
        const responseText = await handleSlashCommand(text, activeProject, availableProviders, checkProviders, isCloneMode)

        // Handle special markers
        if (responseText === '__LOGIN_PICKER__') {
          setInput('')
          await openLoginPicker()
          return
        }

        if (responseText === '__CLONE_MODE__') {
          // Enter clone mode
          setSavedNormalMessages([...messages])
          setMessages([])
          setIsCloneMode(true)
          setTheme('green')
          setThemeName('green')
          setInput('')
          setIsStreaming(false)

          // Show greeting
          const greeting = `Hi, I'm ${userName || 'your AI clone'}. Ask me any question to get started.`
          setMessages([{ role: 'assistant', content: greeting }])
          return
        }

        if (responseText === '__EXIT_CLONE__') {
          // Exit clone mode
          setIsCloneMode(false)
          setMessages(savedNormalMessages)
          setSavedNormalMessages([])
          await loadTheme() // Restore original theme
          setInput('')
          setIsStreaming(false)
          return
        }

        if (responseText === '__TRAIN_WIZARD__') {
          // Open train mode selector
          setTrainWizardMode('selector')
          setInput('')
          setIsStreaming(false)
          return
        }

        if (responseText.startsWith('__DECISION__:')) {
          // Make decision using AI with full context
          const question = responseText.substring('__DECISION__:'.length)
          setInput('')
          setIsStreaming(true)
          setStreamingContent('')

          // Stream decision response
          try {
            const decisionPrompt = `Based on everything you know about me (my persona, preferences, values, writing style, safeguards, and past decisions), help me make this decision:

${question}

Consider:
- My values and priorities (from persona and preferences)
- My past decision patterns (from decisions.md)
- Any relevant safeguards or boundaries I've set
- My communication style and how I think

Provide a thoughtful recommendation with reasoning. Structure your response as:
1. Analysis of the situation
2. What I would likely consider important
3. Recommended decision with reasoning
4. Potential concerns or alternatives`

            let fullResponse = ''
            for await (const chunk of sendMessageStream(decisionPrompt, messages, false, streamController.signal)) {
              if (streamCancelledRef.current) break
              fullResponse += chunk
              setStreamingContent(fullResponse)
            }

            if (streamCancelledRef.current) {
              setStreamingContent('')
              return
            }

            const assistantMessage: Message = { role: 'assistant', content: fullResponse }
            const assistantTimestamp = new Date().toISOString()
            session.messages.push({ role: 'assistant', content: fullResponse, timestamp: assistantTimestamp })
            session.updatedAt = assistantTimestamp
            await saveChatSession(session, session.projectRoot)
            setMessages(prev => [...prev, assistantMessage])
            setStreamingContent('')
          } catch (error: any) {
            const errorMessage: Message = {
              role: 'assistant',
              content: `Error making decision: ${error.message}`
            }
            setMessages(prev => [...prev, errorMessage])
            setStreamingContent('')
          } finally {
            setIsStreaming(false)
          }
          return
        }

        const assistantMessage: Message = { role: 'assistant', content: responseText }
        const assistantTimestamp = new Date().toISOString()
        session.messages.push({ role: 'assistant', content: responseText, timestamp: assistantTimestamp })
        session.updatedAt = assistantTimestamp
        await saveChatSession(session, session.projectRoot)

        // Refresh sidebar only for commands that change visible state
        if (text.trim().startsWith('/theme')) {
          await loadTheme()
        }
        if (text.trim().startsWith('/model') || text.trim().startsWith('/logout')) {
          await refreshSidebar()
        }
        setMessages(prev => [...prev, assistantMessage])
        setStreamingContent('')
        return
      }

      // Check if any provider is authenticated
      const hasAuth = availableProviders.claude || availableProviders.codex || availableProviders.gemini
      if (!hasAuth) {
        const noAuthMessage: Message = {
          role: 'assistant',
          content: 'No AI provider authenticated. Run /login first to get started.'
        }
        const noAuthTimestamp = new Date().toISOString()
        session.messages.push({ role: 'assistant', content: noAuthMessage.content, timestamp: noAuthTimestamp })
        session.updatedAt = noAuthTimestamp
        await saveChatSession(session, session.projectRoot)
        setMessages(prev => [...prev, noAuthMessage])
        setStreamingContent('')
        return
      }

      // Stream AI response — throttle state updates to ~20fps to prevent
      // Ink from clearing and redrawing the full layout on every token
      let fullResponse = ''
      let lastFlush = 0
      for await (const chunk of sendMessageStream(text, messages, isCloneMode, streamController.signal)) {
        if (streamCancelledRef.current) break
        fullResponse += chunk
        const now = Date.now()
        if (now - lastFlush >= 50) {
          setStreamingContent(fullResponse)
          lastFlush = now
        }
      }
      if (streamCancelledRef.current) {
        setStreamingContent('')
        return
      }
      setStreamingContent(fullResponse)

      // Add complete assistant message
      const assistantMessage: Message = { role: 'assistant', content: fullResponse }
      const assistantTimestamp = new Date().toISOString()
      session.messages.push({ role: 'assistant', content: fullResponse, timestamp: assistantTimestamp })
      session.updatedAt = assistantTimestamp
      await saveChatSession(session, session.projectRoot)
      // await refreshSidebar()  // REMOVED: Lag after every AI response!
      setMessages(prev => [...prev, assistantMessage])
      setStreamingContent('')
    } catch (error: any) {
      if (streamCancelledRef.current) {
        setStreamingContent('')
        return
      }
      const errorMessage: Message = {
        role: 'assistant',
        content: `Error: ${error.message}`
      }
      const errorTimestamp = new Date().toISOString()
      session.messages.push({ role: 'assistant', content: errorMessage.content, timestamp: errorTimestamp })
      session.updatedAt = errorTimestamp
      await saveChatSession(session, session.projectRoot)
      // await refreshSidebar()  // REMOVED: Lag on errors
      setMessages(prev => [...prev, errorMessage])
      setStreamingContent('')
    } finally {
      streamAbortRef.current = null
      setIsStreaming(false)
    }
  }

  const provider = (snapshot?.provider ?? 'claude') as Provider
  const projectNames = useMemo(() => projectSummaries.map(summary => summary.project.name), [projectSummaries])
  const slashState = useMemo(() => getSlashState(input, provider, projectNames, availableProviders), [input, provider, projectNames, availableProviders])
  const allSlashSuggestions = slashState?.suggestions ?? []
  // In clone mode, only show /exit command
  const slashSuggestions = isCloneMode
    ? allSlashSuggestions.filter(s => s.value === 'exit')
    : allSlashSuggestions
  const commandToken = useMemo(() => input.startsWith('/') ? input.slice(1).split(' ')[0].toLowerCase() : '', [input])
  const isValidCommand = Boolean(commandToken) && COMMAND_NAMES.has(commandToken)
  const inputSegments = useMemo(() => buildInputSegments(input, isValidCommand), [input, isValidCommand])

  useEffect(() => {
    if (!slashState) {
      setSlashIndex(0)
      return
    }
    if (slashIndex >= slashSuggestions.length) {
      setSlashIndex(0)
    }
  }, [slashState?.mode, slashState?.command, slashState?.activeParam, slashSuggestions.length])

  useEffect(() => {
    if (!slashState || slashState.mode !== 'command') return
    if (COMMAND_NAMES.has(commandToken)) {
      const matchIndex = slashSuggestions.findIndex(item => item.value.split(' ')[0] === commandToken)
      if (matchIndex >= 0) {
        setSlashIndex(matchIndex)
      }
      return
    }
    if (slashIndex !== 0) {
      setSlashIndex(0)
    }
  }, [commandToken, slashState?.mode, slashSuggestions.length])

  const activeSuggestion = slashSuggestions[slashIndex] ?? slashSuggestions[0]
  const slashHint = slashState
    ? (slashState.mode === 'param'
      ? getCommandHint(slashState.command, input)
      : (activeSuggestion?.usage
        ? `${activeSuggestion.usage}${activeSuggestion.description ? ` — ${activeSuggestion.description}` : ''}`
        : null))
    : null

  const shouldAppendSpaceForParam = (command: string, value: string) => {
    if ((command === 'remember' || command === 'forget') && value === '--project') {
      return true
    }
    if ((command === 'remember' || command === 'forget' || command === 'list') && value === '--global') {
      return true
    }
    if (['persona', 'skills', 'preferences', 'hobbies'].includes(command) && (value === 'set' || value === 'append')) {
      return true
    }
    if (command === 'projects' && (value === 'use' || value === 'remove')) {
      return true
    }
    return false
  }

  const applyCommandSuggestion = (suggestion: SlashSuggestion, withSpace: boolean) => {
    const base = `/${suggestion.value}`
    const shouldSpace = withSpace && Boolean(suggestion.usage && /[<[]/.test(suggestion.usage))
    setInput(shouldSpace ? `${base} ` : base)
  }

  const applyParamSuggestion = (suggestion: SlashSuggestion) => {
    const raw = input.slice(1)
    const tokens = raw.split(' ')
    const command = tokens[0] ?? ''
    const params = tokens.slice(1)
    if (params.length === 0) {
      params.push('')
    }
    const index = Math.max(0, params.length - 1)
    params[index] = suggestion.value
    let next = `/${command} ${params.join(' ')}`.trimEnd()
    if (shouldAppendSpaceForParam(command, suggestion.value)) {
      next = `${next} `
    }
    setInput(next)
  }

  const handleInputKey = useCallback((_inputValue: string, key: any) => {
    if (!slashState || slashSuggestions.length === 0) return false
    if (key.tab) {
      const suggestion = slashSuggestions[slashIndex]
      if (!suggestion) return false
      if (slashState.mode === 'command') {
        applyCommandSuggestion(suggestion, true)
      } else {
        applyParamSuggestion(suggestion)
      }
      return true
    }
    if (!(key.upArrow || key.downArrow)) return false

    const direction = key.upArrow ? -1 : 1
    const nextIndex = (slashIndex + direction + slashSuggestions.length) % slashSuggestions.length
    setSlashIndex(nextIndex)

    // Auto-preview only in param mode; command mode preview hides the suggestion list
    if (slashState.mode === 'param') {
      const suggestion = slashSuggestions[nextIndex]
      if (suggestion) applyParamSuggestion(suggestion)
    }

    return true
  }, [slashState, slashSuggestions, slashIndex])

  const dashboard = useMemo(() => (
    <Dashboard
      snapshot={snapshot}
      recentChats={recentChats}
      isStreaming={isStreaming}
      projectSummaries={projectSummaries}
      activeProject={activeProject}
      themeName={themeName}
      isCloneMode={isCloneMode}
    />
  ), [snapshot, recentChats, isStreaming, projectSummaries, activeProject, themeName, isCloneMode])

  const messageList = useMemo(() => (
    <MessageList
      messages={messages}
      isStreaming={isStreaming}
      streamingContent={streamingContent}
      themeName={themeName}
    />
  ), [messages, isStreaming, streamingContent, themeName])

  return (
    <Box flexDirection="column" padding={0}>
      {trainWizardMode === 'selector' ? (
        <TrainModeSelector
          onSelect={(mode) => {
            setTrainWizardMode(mode)
          }}
          onCancel={() => setTrainWizardMode('none')}
        />
      ) : trainWizardMode === 'tone' ? (
        <TrainWizard
          onComplete={async (result) => {
            setTrainWizardMode('none')
            await refreshSidebar()
            await appendMessage('assistant', 'Tone analysis complete! Your writing style profile has been saved to tone.md and will be used in all future responses.')
          }}
          onCancel={() => setTrainWizardMode('none')}
        />
      ) : trainWizardMode === 'decision' ? (
        <DecisionTrainingWizard
          onComplete={async (result) => {
            setTrainWizardMode('none')
            await refreshSidebar()
            await appendMessage('assistant', result)
          }}
          onCancel={() => setTrainWizardMode('none')}
        />
      ) : showProjectWizard ? (
        <ProjectWizard
          onComplete={async (project) => {
            setShowProjectWizard(false)
            await setActiveProject(project.id)
            setActiveProjectState(project)
            await refreshSidebar()
            await appendMessage('assistant', `Project "${project.name}" created successfully!\nLocation: ${project.rootDir}/.null0/`)
          }}
          onCancel={() => setShowProjectWizard(false)}
        />
      ) : showGenerateWizard ? (
        <GenerateWizard
          onComplete={async (contextPath) => {
            setShowGenerateWizard(false)
            await refreshSidebar()
            await appendMessage('assistant', `Context generated successfully!\nSaved to: ${contextPath}`)
          }}
          onCancel={() => setShowGenerateWizard(false)}
          projectRoot={activeProject?.rootDir}
        />
      ) : (
        <>
          {messages.length === 0 && !isStreaming ? dashboard : (
            <Box flexDirection="row" marginBottom={1}>
              <Text color={theme.accent}>●</Text>
              <Text color={theme.secondary}> null0</Text>
              {isCloneMode && <Text color="green"> · Clone</Text>}
              <Text color={theme.secondary}> · {snapshot?.model || 'claude-sonnet-4'} · ~{(snapshot?.tokenEstimate ?? 0).toLocaleString()} tokens</Text>
            </Box>
          )}

          {messageList}

          <ChatPicker state={chatPicker} themeName={themeName} />
        </>
      )}

      {loginPicker.open && !showProjectWizard && !showGenerateWizard && (
        <Box
          flexDirection="column"
          borderStyle="round"
          borderColor={theme.border}
          paddingX={2}
          paddingY={1}
          marginBottom={0}
        >
          {loginPicker.status === 'authenticating' ? (
            <>
              <Text color={theme.primary} bold>Authenticating...</Text>
              <Box marginTop={1}>
                <Text color={theme.secondary}>
                  <Spinner type="dots" /> Waiting for browser authentication...
                </Text>
              </Box>
            </>
          ) : loginPicker.status === 'apikey' ? (
            <>
              <Text color={theme.primary} bold>Enter Gemini API Key</Text>
              <Box marginTop={1}>
                <Text color={theme.secondary}>API Key: </Text>
                <Text color={theme.primary}>{loginPicker.apiKeyInput ? '•'.repeat(loginPicker.apiKeyInput.length) : ''}</Text>
                <Text color="#ffffff">▌</Text>
              </Box>
              <Text color={theme.secondary}>Press Enter to save, Escape to cancel</Text>
            </>
          ) : (
            <>
              <Text color={theme.primary} bold>Login to a Provider</Text>
              <Text color={theme.secondary}>Select a provider to authenticate:</Text>
              {loginPicker.options.map((option, index) => {
                const isSelected = index === loginPicker.index
                return (
                  <Box key={option.value} marginTop={1}>
                    <Text color={isSelected ? theme.success : theme.secondary}>
                      {isSelected ? symbols.pointer : ' '} {option.label}
                    </Text>
                  </Box>
                )
              })}
              <Text color={theme.secondary}>Press Enter to select, Escape to cancel</Text>
            </>
          )}
        </Box>
      )}

      {isStreaming && (
        <Box marginBottom={0}>
          <Text color={theme.secondary}>
            <Spinner type="dots" /> Thinking...
          </Text>
        </Box>
      )}

      <Box
        borderStyle="round"
        borderColor={theme.border}
        paddingX={2}
        paddingY={0}
        marginTop={0}
      >
        <TextInput
          label=">"
          layout="inline"
          placeholder="Ask me anything..."
          value={input}
          valueSegments={inputSegments}
          labelColor={theme.secondary}
          onChange={setInput}
          onSubmit={handleSubmit}
          onKey={handleInputKey}
          isActive={!isStreaming && !chatPicker.open && !loginPicker.open && !showProjectWizard && !showGenerateWizard && trainWizardMode === 'none'}
        />
      </Box>

      {!isCloneMode && (
        <Box marginTop={0}>
          <Text color="#a855f7">Project: </Text>
          <Text color={activeProject ? theme.success : theme.secondary}>
            {activeProject?.name ?? 'None'}
          </Text>
          <Text color="#a855f7"> · Dir: </Text>
          <Text color={theme.secondary}>{process.cwd()}</Text>
        </Box>
      )}

      {slashState && !chatPicker.open && !isValidCommand && (
        <Box flexDirection="column" marginTop={1}>
            <Text color={theme.accent}>
              {slashState.mode === 'param' ? 'Slash options' : 'Slash commands'}
            </Text>
          {slashSuggestions.length === 0 && (
            <Text color={theme.secondary}>No suggestions.</Text>
          )}
          {(() => {
            const maxVisible = 10
            const start = Math.max(0, Math.min(slashIndex - Math.floor(maxVisible / 2), slashSuggestions.length - maxVisible))
            const visible = slashSuggestions.slice(start, start + maxVisible)
            return visible.map((item, i) => {
              const index = start + i
              return (
                <Box key={`${item.kind}-${item.label}-${index}`}>
                  <Text color={index === slashIndex ? theme.primary : theme.secondary}>
                    {index === slashIndex ? symbols.pointer : ' '} {item.label}
                  </Text>
                  {item.description && (
                    <Text color={theme.secondary}> — {item.description}</Text>
                  )}
                </Box>
              )
            })
          })()}
          {slashHint && (
            <Text color={theme.secondary}>Hint: {slashHint}</Text>
          )}
        </Box>
      )}
      {isValidCommand && slashHint && !chatPicker.open && (
        <Box marginTop={1}>
          <Text color={theme.secondary}>Hint: {slashHint}</Text>
        </Box>
      )}

      {showExitMessage && (
        <Box marginTop={1}>
          <Text color={theme.secondary}>Press Ctrl+C to exit</Text>
        </Box>
      )}
    </Box>
  )
}
