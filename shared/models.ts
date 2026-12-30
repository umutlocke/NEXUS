export type Local = 'ollama' | 'studio'
export type Level = 'low' | 'medium' | 'high' | boolean
export type Model = { name: string; levels: Level[] }
export function local(p: string): p is Local {
  return p === 'ollama' || p === 'studio'
}
export const apiModels = ['gpt-5.4-mini', 'gpt-5.4']
export const apiLevels = ['low', 'medium', 'high'] as const
export function apiModel(id: string) {
  const [model, effort, ...extra] = id.split(':')
  if (extra.length || !apiModels.includes(model)) return
  const level = apiLevels.find((l) => l === effort)
  if (effort !== undefined && !level) return
  return { model, level }
}
export const paidApi = (p: string | undefined) =>
  p === 'openai' || p === 'anthropic' || p === 'compatible'
export const labels = {
  codex: 'Codex',
  claude: 'Claude Code',
  ollama: 'Ollama',
  studio: 'LM Studio',
  openai: 'OpenAI API',
  anthropic: 'Anthropic API',
  compatible: 'Kompatible API',
}
