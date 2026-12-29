export type Local = 'ollama' | 'studio'
export type Level = 'low' | 'medium' | 'high' | boolean
export type Model = { name: string; levels: Level[] }
export function local(p: string): p is Local {
  return p === 'ollama' || p === 'studio'
}
export const labels = {
  codex: 'Codex',
  claude: 'Claude Code',
  ollama: 'Ollama',
  studio: 'LM Studio',
  openai: 'OpenAI API',
}
