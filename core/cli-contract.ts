import type { Provider } from '../shared/api'
import { modelId } from '../shared/api'
import { tiers } from '../shared/capabilities'

export function cliCapabilities(help: string) {
  const block = help.match(/^[ \t]*(?:-\w,\s*)?--effort\s+[<[].*(?:\r?\n[ \t]+(?![ \t-]).*)*/m)?.[0]
  const effortLevels = tiers.filter((t) => block && new RegExp('\\b' + t + '\\b', 'i').test(block))
  return {
    effortLevels,
    effort: effortLevels.length > 0,
    customModel: /^\s*(?:-\w,\s*)?--model\s+[<[]/m.test(help),
  }
}

export function modelArgs(model = '') {
  const value = modelId.parse(model)
  return value ? ['--model', value] : []
}

// Ohne diese Sperren könnte Codex lokale Dateien lesen. Fehlt eine, startet kein Auftrag.
const fileTools = ['shell_tool', 'unified_exec', 'view_image']
// Weitere Werkzeuge und Kontoverbindungen, die ein Textauftrag nicht braucht.
const extras = [
  'apps',
  'plugins',
  'remote_plugin',
  'hooks',
  'browser_use',
  'browser_use_external',
  'computer_use',
  'in_app_browser',
  'image_generation',
  'memories',
  'tool_suggest',
  'skill_mcp_dependency_install',
  'workspace_dependencies',
]

/**
 * Wählt aus `codex features list` die abzuschaltenden Funktionen. Codex bricht bei unbekannten
 * Namen ab, daher zählen nur gelistete. Ohne vollständige Dateisperre ist das Ergebnis undefined.
 */
export function codexLocks(list: string) {
  const known = new Set(
    list
      .split(/\r?\n/)
      .flatMap((line) => /^(\w[\w.]*)\s.*\s(?:true|false)\s*$/.exec(line)?.[1] ?? []),
  )
  if (!fileTools.every((name) => known.has(name))) return undefined
  return [...fileTools, ...extras.filter((name) => known.has(name))]
}

export function cliArgs(
  p: Provider,
  model?: string,
  level?: string,
  locks: readonly string[] = fileTools,
) {
  const effort = level ? ['--effort', level] : []
  return p === 'codex'
    ? [
        'exec',
        ...effort,
        ...modelArgs(model),
        '--json',
        '--ephemeral',
        '--ignore-user-config',
        '--sandbox',
        'read-only',
        '--web-search',
        'disabled',
        '--no-subagents',
        ...locks.flatMap((name) => ['--disable', name]),
        '--skip-git-repo-check',
        '-',
      ]
    : [
        '-p',
        ...effort,
        ...modelArgs(model),
        '--output-format',
        'stream-json',
        '--verbose',
        '--include-partial-messages',
        '--safe-mode',
        '--strict-mcp-config',
        '--tools',
        '',
        '--permission-mode',
        'dontAsk',
        '--no-session-persistence',
      ]
}

/** Optionen, die NEXUS bei jedem Aufruf braucht und die in der CLI-Hilfe fehlen. */
export function missingOptions(p: Provider, help: string) {
  const known = new Set(help.match(/--[a-z][a-z-]*/g))
  return cliArgs(p).filter((arg) => arg.startsWith('--') && !known.has(arg))
}

// Die Reihenfolge zählt: Eindeutige Ursachen stehen vor allgemeinen Netzwerkmeldungen.
const causes: [RegExp, string][] = [
  [
    /unexpected argument|unknown option|unrecognized (option|argument)/i,
    'Die CLI-Version kennt eine benötigte Option nicht. CLI aktualisieren.',
  ],
  [
    /usage.?limit|hit your [\w ]*limit|quota exceeded|insufficient_quota|credit balance/i,
    'Das Kontingent ist ausgeschöpft. Später erneut versuchen oder ein anderes Modell wählen.',
  ],
  [
    /too many requests|rate.?limit|\b429\b/i,
    'Der Anbieter begrenzt gerade die Anfragen. Später erneut versuchen.',
  ],
  [
    /not logged in|\/login\b|\b401\b|unauthorized|authentication_(error|failed)|invalid api key|(refresh|oauth|access) token/i,
    'Die Anmeldung ist abgelaufen oder ungültig. In der CLI neu anmelden.',
  ],
  [
    /model_not_found|issue with the selected model|model.{0,120}(not supported|does not exist|not found)/i,
    'Das gewählte Modell ist für dieses Konto nicht verfügbar.',
  ],
  [
    /prompt is too long|input is too long|context.?(window|length)|prompt_too_long/i,
    'Auftrag und Kontext sind für das Modell zu lang.',
  ],
  [
    /overloaded|at capacity|\b(500|502|503|529)\b|server_error/i,
    'Der Anbieter ist überlastet oder gestört. Später erneut versuchen.',
  ],
  [
    /unable to connect|error sending request|stream disconnected|connection (error|refused|reset)|ECONN\w+|ENOTFOUND|ETIMEDOUT|\bdns\b|certificate/i,
    'Keine Verbindung zum Anbieter. Netzwerk und Proxy prüfen.',
  ],
]

/** Liefert nur feste Texte. CLI-Meldungen können Pfade, Kontodaten oder Auftragsinhalte enthalten. */
export function failureCause(...messages: string[]) {
  for (const message of messages) {
    const cause = causes.find(([pattern]) => pattern.test(message))
    if (cause) return cause[1]
  }
  return undefined
}
