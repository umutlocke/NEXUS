import type { ReactNode } from 'react'
import { rules, type Right, type Team } from '../shared/api'
import type { SkillData } from '../shared/skills'
import type { SkillEntry } from '../shared/skill-editor'

export const providerList = ['codex', 'claude', 'ollama', 'studio', 'openai', 'anthropic', 'compatible'] as const
export const providerLabels: Record<(typeof providerList)[number], string> = {
  codex: 'Codex',
  claude: 'Claude',
  ollama: 'Ollama (lokal)',
  studio: 'LM Studio (lokal)',
  openai: 'OpenAI API',
  anthropic: 'Anthropic API',
  compatible: 'Kompatible API',
}

export type Form = {
  id: string
  name: string
  description: string
  version: string
  keywords: string
  category: string
  purpose: string
  scope: 'global' | 'project'
  project: string
  providers: string[]
  rights: string[]
  tools: string
  body: string
}
export type DraftDecision = 'import' | 'take' | 'keep'

export function emptyForm(): Form {
  return {
    id: '',
    name: '',
    description: '',
    version: '1.0.0',
    keywords: '',
    category: '',
    purpose: '',
    scope: 'global',
    project: '',
    providers: [],
    rights: [],
    tools: '',
    body: '',
  }
}
export function formFromEntry(entry: SkillEntry): Form {
  return {
    id: entry.id,
    name: entry.name,
    description: entry.description,
    version: entry.version,
    keywords: entry.keywords.join(', '),
    category: entry.category ?? '',
    purpose: entry.purpose ?? '',
    scope: entry.scope ?? 'global',
    project: entry.project ?? '',
    providers: entry.compatibility?.providers ? [...entry.compatibility.providers] : [],
    rights: entry.compatibility?.rights ? [...entry.compatibility.rights] : [],
    tools: entry.compatibility?.tools ? entry.compatibility.tools.join(', ') : '',
    body: entry.body,
  }
}
export function formToData(form: Form): SkillData {
  const keywords = form.keywords
    .split(/[,\n]/)
    .map((value) => value.trim())
    .filter(Boolean)
  const tools = form.tools
    .split(/[,\n]/)
    .map((value) => value.trim())
    .filter(Boolean)
  const compatibility: Record<string, unknown> = {}
  if (form.providers.length) compatibility.providers = form.providers
  if (form.rights.length) compatibility.rights = form.rights
  if (tools.length) compatibility.tools = tools
  const data: Record<string, unknown> = {
    id: form.id.trim(),
    name: form.name.trim(),
    description: form.description.trim(),
    version: form.version.trim(),
    keywords,
    body: form.body,
  }
  if (form.category.trim()) data.category = form.category.trim()
  if (form.purpose.trim()) data.purpose = form.purpose.trim()
  if (form.scope === 'project') {
    data.scope = 'project'
    if (form.project.trim()) data.project = form.project.trim()
  }
  if (Object.keys(compatibility).length) data.compatibility = compatibility
  return data as SkillData
}
export function errorText(error: unknown) {
  if (!(error instanceof Error)) return 'Unbekannter Fehler.'
  const message = error.message
  if (message.trim().startsWith('[')) {
    try {
      const issues = JSON.parse(message) as Array<{ path?: Array<string | number>; message?: string }>
      if (Array.isArray(issues) && issues.length)
        return issues
          .slice(0, 4)
          .map((issue) => (issue.path?.join('.') || 'Eingabe') + ': ' + (issue.message || 'ungültig'))
          .join(' · ')
    } catch {}
  }
  return message
}
export function stamp(value: number) {
  if (!value) return 'unbekannt'
  return new Date(value).toLocaleString('de-DE')
}

/** Sichere, einfache Markdown-Vorschau. Kein HTML, keine Ausführung. */
export function MarkdownPreview({ text }: { text: string }) {
  const lines = text.replaceAll('\r\n', '\n').split('\n')
  const blocks: ReactNode[] = []
  let code: string[] = []
  let inCode = false
  const pushParagraph: ReactNode[] = []
  const flushParagraph = () => {
    if (pushParagraph.length) {
      blocks.push(<p key={'p' + blocks.length}>{pushParagraph.join(' ')}</p>)
      pushParagraph.length = 0
    }
  }
  for (const line of lines) {
    if (line.startsWith('```')) {
      flushParagraph()
      if (inCode) {
        blocks.push(
          <pre key={'c' + blocks.length}>
            <code>{code.join('\n')}</code>
          </pre>,
        )
        code = []
        inCode = false
      } else inCode = true
      continue
    }
    if (inCode) {
      code.push(line)
      continue
    }
    if (!line.trim()) {
      flushParagraph()
      continue
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line)
    if (heading) {
      flushParagraph()
      const level = heading[1].length
      blocks.push(
        level === 1 ? (
          <h3 key={'h' + blocks.length}>{heading[2]}</h3>
        ) : level === 2 ? (
          <h4 key={'h' + blocks.length}>{heading[2]}</h4>
        ) : (
          <h5 key={'h' + blocks.length}>{heading[2]}</h5>
        ),
      )
      continue
    }
    const item = /^\s*[-*]\s+(.*)$/.exec(line)
    if (item) {
      flushParagraph()
      blocks.push(<li key={'l' + blocks.length}>{item[1]}</li>)
      continue
    }
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    if (numbered) {
      flushParagraph()
      blocks.push(<li key={'n' + blocks.length}>{numbered[1]}</li>)
      continue
    }
    pushParagraph.push(line)
  }
  flushParagraph()
  if (inCode && code.length)
    blocks.push(
      <pre key={'c' + blocks.length}>
        <code>{code.join('\n')}</code>
      </pre>,
    )
  return <div className="skill-markdown">{blocks}</div>
}

export function agentCompatibility(skill: SkillEntry, team: Team) {
  const required = (skill.compatibility?.rights ?? []) as Right[]
  return team.agents
    .filter((agent) => agent.state === 'active')
    .filter((agent) => {
      if (
        skill.compatibility?.providers?.length &&
        !skill.compatibility.providers.includes(agent.provider)
      )
        return false
      if (!required.length) return true
      const position = team.positions.find((item) => item.id === agent.position)
      if (!position) return false
      return required.every((right) => (position.policy[right] ?? 'deny') !== 'deny')
    })
    .map((agent) => {
      const position = team.positions.find((item) => item.id === agent.position)
      return agent.name + (position ? ' · ' + position.name : '')
    })
}
export function compatibilitySummary(skill: SkillEntry | undefined) {
  if (!skill) return ''
  const providers = skill.compatibility?.providers
  const rights = skill.compatibility?.rights ?? []
  const tools = skill.compatibility?.tools ?? []
  return [
    providers?.length ? providers.map((p) => providerLabels[p] ?? p).join(', ') : 'Anbieterunabhängig',
    rights.length
      ? 'Rechte: ' + rights.map((right) => rules[right as Right] ?? right).join(', ')
      : 'keine besonderen Rechte',
    tools.length ? 'Werkzeuge (nur Hinweis): ' + tools.join(', ') : 'keine Werkzeuge',
    skill.scope === 'project' ? 'Projektbezogen: ' + skill.project : 'Global',
  ].join(' · ')
}
