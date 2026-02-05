export type Theme = {
  primary: string
  secondary: string
  accent: string
  success: string
  warning: string
  error: string
  border: string
  panel: string
  userBackground: string
  userText: string
}

export const themes: Record<string, Theme> = {
  dark: {
    primary: '#ffffff',
    secondary: '#b7bdc9',
    accent: '#a855f7',
    success: '#6aa7ff',
    warning: '#a855f7',
    error: '#ff5f56',
    border: '#3f4654',
    panel: '#2b313d',
    userBackground: '#2b3442',
    userText: '#e6f0ff'
  },
  light: {
    primary: '#1f2937',
    secondary: '#4b5563',
    accent: '#9333ea',
    success: '#1d4ed8',
    warning: '#9333ea',
    error: '#b91c1c',
    border: '#b8c0d4',
    panel: '#e3e7ef',
    userBackground: '#d6dce8',
    userText: '#111827'
  },
  midnight: {
    primary: '#f8fafc',
    secondary: '#94a3b8',
    accent: '#a855f7',
    success: '#60a5fa',
    warning: '#a855f7',
    error: '#f87171',
    border: '#334155',
    panel: '#1e293b',
    userBackground: '#243447',
    userText: '#e2e8f0'
  },
  ember: {
    primary: '#fff5f0',
    secondary: '#f2c9b6',
    accent: '#c084fc',
    success: '#7aa2f7',
    warning: '#c084fc',
    error: '#ff4d4f',
    border: '#4a2f2a',
    panel: '#2a1c1b',
    userBackground: '#3a2420',
    userText: '#ffe9df'
  },
  ocean: {
    primary: '#f0fbff',
    secondary: '#9cc5d3',
    accent: '#a855f7',
    success: '#5aa9ff',
    warning: '#a855f7',
    error: '#ff6b6b',
    border: '#2b4a57',
    panel: '#1c2f38',
    userBackground: '#223844',
    userText: '#e6f7ff'
  },
  green: {
    primary: '#e8ffe8',
    secondary: '#a8d5a8',
    accent: '#4ade80',
    success: '#22c55e',
    warning: '#4ade80',
    error: '#ff6b6b',
    border: '#2d5a3d',
    panel: '#1a3a2a',
    userBackground: '#234a34',
    userText: '#d9ffd9'
  }
}

export const theme: Theme = { ...themes.dark }

export function setTheme(name: string): Theme {
  const selected = themes[name] ?? themes.dark
  Object.assign(theme, selected)
  return theme
}

export function listThemes(): string[] {
  return Object.keys(themes)
}

export const symbols = {
  selected: '●',
  unselected: '○',
  checked: '×',
  unchecked: ' ',
  pointer: '›'
}
