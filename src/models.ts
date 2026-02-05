export type Provider = 'claude' | 'codex' | 'gemini'

export interface ModelOption {
  label: string
  value: string
  description: string
}

export const modelsByProvider: Record<Provider, ModelOption[]> = {
  claude: [
    { label: 'Claude Sonnet 4', value: 'claude-sonnet-4', description: 'Fast, balanced (recommended)' },
    { label: 'Claude Opus 4', value: 'claude-opus-4', description: 'Most capable, slower' },
    { label: 'Claude Haiku 4', value: 'claude-haiku-4', description: 'Fastest, lightweight tasks' }
  ],
  codex: [
    { label: 'GPT-5.2-Codex', value: 'gpt-5.2-codex', description: 'Most advanced Codex coding model (recommended)' },
    { label: 'GPT-5.1-Codex-Max', value: 'gpt-5.1-codex-max', description: 'Long-horizon, project-scale work' },
    { label: 'GPT-5.1-Codex', value: 'gpt-5.1-codex', description: 'Legacy Codex model' },
    { label: 'GPT-5.1-Codex-Mini', value: 'gpt-5.1-codex-mini', description: 'Lower-cost, higher-volume work' },
    { label: 'GPT-5.2', value: 'gpt-5.2', description: 'Best general agentic model' },
    { label: 'GPT-5.1', value: 'gpt-5.1', description: 'Strong general model' },
    { label: 'GPT-5', value: 'gpt-5', description: 'Legacy flagship model' },
    { label: 'GPT-5-Codex', value: 'gpt-5-codex', description: 'Legacy Codex model' },
    { label: 'GPT-5-Codex-Mini', value: 'gpt-5-codex-mini', description: 'Legacy smaller Codex model' }
  ],
  gemini: [
    { label: 'Gemini 2.0 Flash', value: 'gemini-2.0-flash', description: 'Fast and capable (recommended)' },
    { label: 'Gemini 2.0 Pro', value: 'gemini-2.0-pro', description: 'Most capable' },
    { label: 'Gemini 1.5 Pro', value: 'gemini-1.5-pro', description: 'Previous generation' }
  ]
}

export function listModelValues(provider: Provider): string[] {
  return modelsByProvider[provider].map((model) => model.value)
}
