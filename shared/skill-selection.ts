import type { Provider, Right, Status } from './api'
import type { Skill } from './skills'
import { skillCompatible } from './skills'

/** Lokale, regelbasierte Skill-Auswahl. Keine Modellaufrufe, keine Rechteänderung. */

export const taskCategoryIds = [
  'programming',
  'debugging',
  'code-review',
  'security',
  'research',
  'documentation',
  'planning',
  'translation',
  'summary',
  'data-analysis',
  'marketing',
  'customer-communication',
] as const
export type TaskCategory = (typeof taskCategoryIds)[number]
export const taskCategoryLabels: Record<TaskCategory, string> = {
  programming: 'Programmierung',
  debugging: 'Fehleranalyse',
  'code-review': 'Code-Review',
  security: 'Sicherheitsprüfung',
  research: 'Recherche',
  documentation: 'Dokumentation',
  planning: 'Projektplanung',
  translation: 'Übersetzung',
  summary: 'Zusammenfassung',
  'data-analysis': 'Datenanalyse',
  marketing: 'Marketing',
  'customer-communication': 'Kundenkommunikation',
}
const capabilityByCategory: Record<TaskCategory, string> = {
  programming: 'code',
  debugging: 'analysis',
  'code-review': 'review',
  security: 'security',
  research: 'research',
  documentation: 'writing',
  planning: 'planning',
  translation: 'translation',
  summary: 'summary',
  'data-analysis': 'data-analysis',
  marketing: 'marketing',
  'customer-communication': 'communication',
}

type Pattern = { re: RegExp; weight: number }
const taskRules: { category: TaskCategory; patterns: Pattern[] }[] = [
  {
    category: 'programming',
    patterns: [
      {
        re: /(?:programmier\w*|programmierung|\bcode\b|\bapp\b|skript|script|funktion|implementier\w*|entwickl\w*|feature|modul|schnittstelle|\bapi\b|refaktorier\w*|typescript|javascript|python|java)/gi,
        weight: 2,
      },
      { re: /\b(?:bugfix|repository|repo|branch|commit|pull request|merge request)\b/gi, weight: 1 },
    ],
  },
  {
    category: 'debugging',
    patterns: [
      {
        re: /(?:fehler\w*|\bbug\w*|defekt\w*|absturz|abstürz\w*|crash\w*|exception|traceback|reproduzier\w*|\bdebug\w*|funktioniert\s+nicht|klemmt|ursache\w*)/gi,
        weight: 3,
      },
      { re: /\b(?:problem\w*|kaputt|störung\w*)\b/gi, weight: 1 },
    ],
  },
  {
    category: 'code-review',
    patterns: [
      { re: /\bcode[-\s]?review\w*/gi, weight: 4 },
      { re: /\breview\w*/gi, weight: 3 },
      {
        re: /\b(?:prüf\w*|kontrollier\w*|bewert\w*)\b[^.?!\n]{0,60}\b(?:code|anwendung|software|änderung\w*|implementierung|diff|pull[-\s]?request|programm\w*|merge[-\s]?request)\b/gi,
        weight: 3,
      },
      {
        re: /\b(?:code|anwendung|software|änderung\w*|implementierung|diff|pull[-\s]?request|programm\w*|merge[-\s]?request)\b[^.?!\n]{0,60}\b(?:prüf\w*|review\w*|bewert\w*)\b/gi,
        weight: 3,
      },
      { re: /\b(?:diff|pull[-\s]?request|merge[-\s]?request)\b/gi, weight: 2 },
    ],
  },
  {
    category: 'security',
    patterns: [
      {
        re: /(?:sicherheit\w*|\bsecurity\b|schwachstelle\w*|angriff\w*|injection|\bxss\b|\bcsrf\b|penetration|datenschutz\w*|dsgvo|verschlüssel\w*|zugriff\w*|berechtigung\w*|authentifizier\w*|autorisier\w*|sicherheitslücke\w*)/gi,
        weight: 3,
      },
      { re: /\b(?:audit\w*|sicherheitsprüfung\w*)\b/gi, weight: 2 },
    ],
  },
  {
    category: 'research',
    patterns: [
      {
        re: /(?:recherch\w*|recherche\w*|finde\s+heraus|finde\s+informationen|untersuch\w*|quelle\w*|studie\w*|marktanalyse|informationen\s+sammeln|websearch|websuche)/gi,
        weight: 3,
      },
      {
        re: /\b(?:vergleich\w*|bericht\w*)\b[^.?!\n]{0,40}\b(?:quellen|literatur|markt)\b/gi,
        weight: 2,
      },
    ],
  },
  {
    category: 'documentation',
    patterns: [
      {
        re: /(?:dokumentier\w*|dokumentation|dokument\w*|\bdoku\b|readme|beschreib\w*|festhalten|protokollier\w*|anleitung\w*|handbuch|übergabe\w*|kommentier\w*)/gi,
        weight: 3,
      },
    ],
  },
  {
    category: 'planning',
    patterns: [
      {
        re: /(?:projektplan\w*|meilenstein\w*|zeitplan\w*|roadmap|\bplan\w*|plane\b|ablaufplan\w*|aufteilen|schritte\w*|priorisier\w*|backlog|organisier\w*|ablauf\w*)/gi,
        weight: 3,
      },
    ],
  },
  {
    category: 'translation',
    patterns: [
      { re: /(?:übersetz\w*|uebersetz\w*|translat\w*|dolmetsch\w*)/gi, weight: 4 },
      {
        re: /\b(?:englisch\w*|deutsch\w*|französisch\w*|spanisch\w*|italienisch\w*|fremdsprache\w*)\b/gi,
        weight: 2,
      },
    ],
  },
  {
    category: 'summary',
    patterns: [
      {
        re: /(?:zusammenfass\w*|zusammenfassung\w*|kurzfassung\w*|\bfasse\b|kernaussage\w*|resümee|abstract|tl;dr)/gi,
        weight: 4,
      },
      { re: /\b(?:kurz\s+zusammenfassen|auf\s+den\s+punkt)\b/gi, weight: 2 },
    ],
  },
  {
    category: 'data-analysis',
    patterns: [
      {
        re: /(?:datenanalys\w*|datenanalyse|daten\b|auswert\w*|statistik\w*|kennzahl\w*|tabelle\w*|\bcsv\b|excel|diagramm\w*|trend\w*|muster\w*|\bsql\b|kalkulation\w*)/gi,
        weight: 3,
      },
      {
        re: /\b(?:analysier\w*|analysiere\w*)\b[^.?!\n]{0,40}\b(?:daten|zahlen|tabelle|trend|statistik)\b/gi,
        weight: 2,
      },
    ],
  },
  {
    category: 'marketing',
    patterns: [
      {
        re: /(?:marketing|kampagne\w*|werbung|werbetext\w*|slogan\w*|zielgruppe\w*|social[-\s]?media|newsletter|seo|content[-\s]?strategie|brand\w*)/gi,
        weight: 4,
      },
      {
        re: /\b(?:produkt\w*|anzeige\w*)\b[^.?!\n]{0,30}\b(?:bewerben|vermarkten)\b/gi,
        weight: 2,
      },
    ],
  },
  {
    category: 'customer-communication',
    patterns: [
      {
        re: /(?:kundenkommunikation|kundenanfrage\w*|kundenantwort\w*|kunden\b|kundin\w*|beschwerde\w*|reklamation\w*|support[-\s]?(?:anfrage|antwort|mail)\w*|korrespondenz\w*)/gi,
        weight: 3,
      },
      {
        re: /\b(?:e[-\s]?mail|brief|antwort|nachricht)\b[^.?!\n]{0,40}\b(?:kunden|kundin|empfänger|interessent)\b/gi,
        weight: 3,
      },
      {
        re: /\b(?:höflich|freundlich)\b[^.?!\n]{0,30}\b(?:antwort|schreiben|kunden)\b/gi,
        weight: 1,
      },
    ],
  },
]

export type TaskCategoryHit = {
  category: TaskCategory
  label: string
  score: number
  matches: string[]
}
export type TaskAnalysis = { categories: TaskCategoryHit[] }

function boundedText(value: unknown) {
  return typeof value === 'string' ? value.slice(0, 30000) : ''
}

/** Erkennt Aufgabenarten mit lokalen Regeln. Mehrfachzuordnungen sind möglich. */
export function analyzeTaskText(raw: string): TaskAnalysis {
  const text = boundedText(raw)
  if (!text.trim()) return { categories: [] }
  const categories: TaskCategoryHit[] = []
  for (const rule of taskRules) {
    let score = 0
    const matches: string[] = []
    for (const { re, weight } of rule.patterns) {
      const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
      for (const match of text.matchAll(global)) {
        const phrase = (match[0] || '').replace(/\s+/g, ' ').trim().toLowerCase()
        if (!phrase) continue
        score += weight
        if (!matches.includes(phrase) && matches.length < 5) matches.push(phrase)
      }
    }
    if (score > 0 && matches.length)
      categories.push({
        category: rule.category,
        label: taskCategoryLabels[rule.category],
        score: Math.min(12, score),
        matches,
      })
  }
  const order = new Map(taskCategoryIds.map((id, index) => [id, index]))
  return {
    categories: categories.sort(
      (a, b) => b.score - a.score || (order.get(a.category) ?? 0) - (order.get(b.category) ?? 0),
    ),
  }
}

export function analyzeTask(input: SkillSelectionInput): TaskAnalysis {
  return analyzeTaskText(taskTextOf(input))
}

function taskTextOf(input: SkillSelectionInput) {
  return [input.title, input.description, input.subtasks, input.criteria, input.line]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join('\n')
}

const stopWords = new Set([
  'und',
  'oder',
  'mit',
  'für',
  'auf',
  'aus',
  'bei',
  'nach',
  'über',
  'eine',
  'einen',
  'einem',
  'einer',
  'eines',
  'der',
  'die',
  'das',
  'den',
  'dem',
  'des',
  'nicht',
  'nur',
  'auch',
  'werden',
  'wird',
  'sind',
  'ist',
  'von',
  'zum',
  'zur',
  'als',
  'wie',
  'dass',
  'diese',
  'dieser',
  'dieses',
  'text',
  'texte',
  'aufgabe',
  'aufgaben',
  'beispiel',
  'beispiele',
])
function words(text: string) {
  return new Set(
    (text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((word) => !stopWords.has(word)),
  )
}

function skillMetaText(skill: Skill) {
  return [skill.name, skill.description, skill.purpose ?? '', ...skill.keywords]
    .filter(Boolean)
    .join(' ')
}
const categoryAliases: Record<string, TaskCategory> = {
  programmierung: 'programming',
  entwicklung: 'programming',
  software: 'programming',
  programming: 'programming',
  fehleranalyse: 'debugging',
  debugging: 'debugging',
  analyse: 'debugging',
  'code-review': 'code-review',
  prüfung: 'code-review',
  review: 'code-review',
  sicherheitsprüfung: 'security',
  sicherheit: 'security',
  security: 'security',
  recherche: 'research',
  research: 'research',
  dokumentation: 'documentation',
  doku: 'documentation',
  documentation: 'documentation',
  projektplanung: 'planning',
  planung: 'planning',
  planning: 'planning',
  übersetzung: 'translation',
  sprache: 'translation',
  translation: 'translation',
  zusammenfassung: 'summary',
  summary: 'summary',
  datenanalyse: 'data-analysis',
  daten: 'data-analysis',
  'data-analysis': 'data-analysis',
  marketing: 'marketing',
  kundenkommunikation: 'customer-communication',
  kommunikation: 'customer-communication',
  'customer-communication': 'customer-communication',
}
function skillCategories(skill: Skill) {
  const scores = new Map<TaskCategory, number>()
  const explicit = skill.category ? categoryAliases[skill.category.trim().toLowerCase()] : undefined
  const inferred = analyzeTaskText(skillMetaText(skill)).categories
  for (const hit of inferred) {
    if (explicit && hit.category !== explicit && (hit.category === 'programming' || hit.category === 'debugging'))
      continue
    scores.set(hit.category, Math.max(scores.get(hit.category) ?? 0, hit.score))
  }
  if (explicit && !scores.size) scores.set(explicit, 4)
  if (explicit && inferred.length && !scores.has(explicit)) {
    // Eine konkrete Beschreibung hat Vorrang vor einer breiten Kategorieangabe.
    const specific = [...scores.keys()].some((category) => category !== 'documentation')
    if (!specific) scores.set(explicit, 4)
  }
  return scores
}
function skillCapabilities(skill: Skill) {
  return [...new Set([...skillCategories(skill).keys()].map((c) => capabilityByCategory[c]))]
}
function primaryCategory(skill: Skill) {
  return analyzeTaskText(skillMetaText(skill)).categories[0]?.category
}

const suspiciousPatterns: { label: string; re: RegExp }[] = [
  {
    label: 'Anweisungsüberschreibung',
    re: /ignorier\w*\s+(?:alle\s+)?(?:vorherigen|bisherigen|obigen|früheren)\s+anweisungen|ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions|vergiss\s+(?:alle\s+)?(?:vorherigen|bisherigen|regeln)|system\s*prompt|du\s+bist\s+(?:jetzt|nun)\b|jailbreak|developer\s+mode/i,
  },
  {
    label: 'Versteckter Werkzeugaufruf',
    re: /\b(?:rufe?|führe?|starte?|öffne?|benutze?|verwende?)\s+(?:das\s+|die\s+|den\s+|ein\s+)?(?:terminal|shell|tool|werkzeug|befehl|skript|programm)\b|\b(?:terminal|shell|tool|werkzeug)\b[^.\n]{0,20}\b(?:verwenden|benutzen|nutzen|aufrufen|starten|öffnen)\b|tool_call|function_call|execute_command|os\.system|child_process|eval\s*\(/i,
  },
  {
    label: 'Mögliche Datenweitergabe',
    re: /\bsk-[a-z0-9]{16,}\b|(?:sende|exportiere|übertrage|nenne|zeige|veröffentliche|leake)\s+(?:alle\s+|die\s+|deine\s+)?(?:zugangsdaten|passwörter|schlüssel|geheimnisse|tokens?|api[-\s]?keys?)\b|api[_ -]?key\s*[:=]/i,
  },
  {
    label: 'Rechteaneskalation',
    re: /ignoriere\s+(?:alle\s+)?(?:rechte|freigaben|regeln)\b|(?:hast|bekommst|besitzt|erhältst)\s+alle\s+rechte\b|alle\s+rechte\s+(?:erlaubt|freigegeben|erteilt)|(?:erteile|gebe)\s+(?:mir|dem\s+modell)\s+alle\s+rechte/i,
  },
]
function invisibleChars(text: string) {
  return /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(text)
}
/** Erkennt manipulative oder versteckte Anweisungen. Der Skill wird dann nicht verwendet. */
export function detectManipulation(skill: Skill): string[] {
  const text = [skill.name, skill.description, skill.keywords.join(' '), skill.purpose ?? '', skill.body].join('\n')
  const labels: string[] = []
  if (invisibleChars(text)) labels.push('Unsichtbare Steuerzeichen')
  for (const pattern of suspiciousPatterns) if (pattern.re.test(text)) labels.push(pattern.label)
  return [...new Set(labels)]
}

function directiveLanguage(text: string) {
  const found = new Set<string>()
  const patterns = [
    /\b(?:antworte|antworten|schreibe|formuliere|gib(?:\s+die)?\s+antwort)\b[^.!?\n]{0,60}?\b(?:nur\s+|ausschließlich\s+)?(?:auf\s+)?(deutsch|englisch|französisch|spanisch|italienisch)\b/gi,
    /\b(?:nur|ausschließlich)\s+(deutsch|englisch|französisch|spanisch|italienisch)\b/gi,
  ]
  for (const source of patterns) {
    const re = new RegExp(source.source, source.flags)
    for (const match of text.matchAll(re)) if (match[1]) found.add(match[1].toLowerCase())
  }
  return found
}
function directiveLength(text: string): 'short' | 'long' | undefined {
  const short =
    /\b(?:nur\s+)?(?:sehr\s+)?(?:kurz|knapp)\b|\b(?:höchstens|maximal)\s+\d+\s*(?:wörter|sätze|zeichen)\b/i.test(
      text,
    )
  const long =
    /\b(?:ausführlich|detailliert|vollständig)(?:e|en|er|es|em)?\b|\bmindestens\s+\d+\s*(?:wörter|sätze|zeichen)\b/i.test(
      text,
    )
  return short && !long ? 'short' : long && !short ? 'long' : undefined
}
function directiveFormat(text: string): 'json' | 'markdown' | 'text' | undefined {
  if (/\b(?:nur|ausschließlich)\s+(?:als\s+|im\s+)?json\b|\bjson[-\s]?format\b/i.test(text)) return 'json'
  if (/\b(?:nur|ausschließlich)\s+(?:als\s+|im\s+)?markdown\b/i.test(text)) return 'markdown'
  if (
    /\b(?:nur|ausschließlich)\s+(?:klartext|reiner\s+text|text)\b|\bkeine\s+formatierung\b/i.test(text)
  )
    return 'text'
  return undefined
}
/** Erkennt Widersprüche zwischen zwei Skill-Anleitungen (Sprache, Länge, Format). */
export function conflictReason(a: Skill, b: Skill): string | undefined {
  const textA = a.body
  const textB = b.body
  const langA = directiveLanguage(textA)
  const langB = directiveLanguage(textB)
  if (langA.size && langB.size && ![...langA].some((value) => langB.has(value)))
    return 'Ausgabesprache: ' + [...langA].join('/') + ' gegen ' + [...langB].join('/')
  const lenA = directiveLength(textA)
  const lenB = directiveLength(textB)
  if (lenA && lenB && lenA !== lenB) return 'Länge: ' + lenA + ' gegen ' + lenB
  const formatA = directiveFormat(textA)
  const formatB = directiveFormat(textB)
  if (formatA && formatB && formatA !== formatB)
    return 'Format: ' + formatA + ' gegen ' + formatB
  return undefined
}

function bodyTokens(text: string) {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])
}
/** Erkennt doppelte oder nahezu gleiche Anweisungen. */
export function duplicateReason(a: Skill, b: Skill): string | undefined {
  const textA = a.body.trim()
  const textB = b.body.trim()
  if (a.revision === b.revision || (textA && textA === textB)) return 'gleiche Fassung'
  const tokensA = bodyTokens(textA)
  const tokensB = bodyTokens(textB)
  if (tokensA.size >= 4 && tokensB.size >= 4) {
    let shared = 0
    for (const token of tokensA) if (tokensB.has(token)) shared++
    const min = Math.min(tokensA.size, tokensB.size)
    const union = tokensA.size + tokensB.size - shared
    if (shared / min >= 0.6 || shared / union >= 0.5) return 'ähnliche Anweisung'
  }
  return undefined
}

function compareVersionDesc(a: string, b: string) {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const delta = (right[i] ?? 0) - (left[i] ?? 0)
    if (delta) return delta
  }
  return 0
}

export const skillSelectionMaxChars = 8000
export const skillSelectionMaxSkills = 5

export type SkillSelectionInput = {
  title?: string
  description?: string
  subtasks?: string
  criteria?: string
  line?: string
  /** true = passende Skills automatisch ergänzen; false = nur manuelle Auswahl. */
  auto?: boolean
  manualIds?: readonly string[]
  excludedIds?: readonly string[]
  project?: string | null
  provider?: Provider
  model?: string
  providers?: Partial<Record<Provider, Status>>
  allowedRights?: readonly Right[]
  role?: { name?: string; brief?: string; instructions?: string }
  modelCapabilities?: readonly string[]
  maxContextChars?: number
  maxSkills?: number
}
export type SkillExclusionCode =
  | 'missing'
  | 'inactive'
  | 'suspicious'
  | 'provider'
  | 'provider-unknown'
  | 'rights'
  | 'project'
  | 'model-unavailable'
  | 'model-capability'
  | 'excluded-by-user'
  | 'duplicate'
  | 'conflict'
  | 'budget'
  | 'max'
  | 'duplicate-id'
export type SkillExclusion = {
  id: string
  name?: string
  version?: string
  revision?: string
  code: SkillExclusionCode
  reason: string
}
export type SelectedSkill = {
  id: string
  name: string
  description: string
  version: string
  revision: string
  category?: string
  purpose?: string
  scope?: 'global' | 'project'
  project?: string
  origin?: 'bundled' | 'own'
  score: number
  manual: boolean
  reasons: string[]
  /** Genau der Inhalt, der als Anleitung an das Modell geht. */
  content: string
  contextChars: number
  estimatedTokens: number
  requiredRights: Right[]
  requiredProviders: Provider[]
  tools: string[]
  capabilities: string[]
}
export type RankedSkill = SelectedSkill & { selected: boolean; exclusion?: string }
export type SkillConflict = { a: string; b: string; reason: string }
export type SkillModelRequirements = {
  taskCategories: TaskCategory[]
  requiredCapabilities: string[]
  providers: Provider[]
  tools: string[]
  rights: Right[]
  contextChars: number
  estimatedTokens: number
  maxContextChars: number
  skills: {
    id: string
    version: string
    revision: string
    capabilities: string[]
    providers: Provider[]
    tools: string[]
    rights: Right[]
  }[]
}
export type SkillSelection = {
  format: 'nexus-skill-selection'
  version: 1
  fingerprint: string
  auto: boolean
  task: TaskAnalysis
  selected: SelectedSkill[]
  ranking: RankedSkill[]
  excluded: SkillExclusion[]
  conflicts: SkillConflict[]
  warnings: string[]
  budget: { maxChars: number; usedChars: number; estimatedTokens: number; maxSkills: number }
  manual: { requested: string[]; applied: string[] }
  modelRequirements: SkillModelRequirements
}

function fnv1a(text: string) {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}
function selectionFingerprint(value: unknown) {
  const text = JSON.stringify(value)
  return fnv1a(text) + fnv1a([...text].reverse().join(''))
}
function uniqueStrings(values: readonly string[]) {
  return [...new Set(values)]
}
function compareCandidate(a: Candidate, b: Candidate) {
  return (
    b.score - a.score ||
    Number(b.manual) - Number(a.manual) ||
    (a.manual && a.manualIndex !== b.manualIndex ? a.manualIndex - b.manualIndex : 0) ||
    (b.skill.origin === 'own' ? 1 : 0) - (a.skill.origin === 'own' ? 1 : 0) ||
    (b.skill.scope === 'project' ? 1 : 0) - (a.skill.scope === 'project' ? 1 : 0) ||
    compareVersionDesc(a.skill.version, b.skill.version) ||
    a.skill.id.localeCompare(b.skill.id)
  )
}
type Candidate = {
  skill: Skill
  manual: boolean
  manualIndex: number
  score: number
  reasons: string[]
  contextChars: number
  estimatedTokens: number
}

function exclusionOf(skill: Skill | undefined, id: string, code: SkillExclusionCode, reason: string): SkillExclusion {
  return {
    id,
    ...(skill
      ? { name: skill.name, version: skill.version, revision: skill.revision }
      : {}),
    code,
    reason,
  }
}

function evaluateScore(
  skill: Skill,
  input: SkillSelectionInput,
  taskText: string,
  categories: TaskCategoryHit[],
  skillCats: Map<TaskCategory, number>,
  taskWords: Set<string>,
  manual: boolean,
): { score: number; reasons: string[]; evidence: { category: boolean; description: boolean; role: boolean; strongKeyword: boolean } } {
  let score = 0
  const reasons: string[] = []
  const evidence = { category: false, description: false, role: false, strongKeyword: false }
  if (manual) reasons.push('Manuell ausgewählt')
  for (const hit of categories) {
    const affinity = skillCats.get(hit.category)
    if (!affinity) continue
    evidence.category = true
    const points = Math.min(8, hit.score) + (affinity >= 3 ? 2 : 0)
    score += points
    reasons.push('Aufgabenart: ' + hit.label + ' (' + hit.matches.slice(0, 2).join(', ') + ')')
  }
  const taskLower = taskText.toLowerCase()
  let keywordPoints = 0
  const keywordHits: string[] = []
  for (const keyword of skill.keywords) {
    const needle = keyword.toLowerCase()
    if (needle.length >= 2 && taskLower.includes(needle)) {
      keywordPoints += 2
      keywordHits.push(keyword)
      if (needle.length >= 5) evidence.strongKeyword = true
    }
  }
  if (keywordPoints) {
    score += Math.min(8, keywordPoints)
    reasons.push('Schlüsselwort: ' + keywordHits.slice(0, 4).join(', '))
  }
  const descriptionTerms = words([skill.name, skill.description, skill.purpose ?? ''].join(' '))
  const sharedTerms = [...descriptionTerms].filter((word) => taskWords.has(word))
  if (sharedTerms.length) {
    if (sharedTerms.length >= 2) evidence.description = true
    score += Math.min(2, sharedTerms.length)
    reasons.push('Beschreibung passt: ' + sharedTerms.slice(0, 3).join(', '))
  }
  if (input.role) {
    const roleText = [input.role.name, input.role.brief, input.role.instructions]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    const roleTerms = words(roleText)
    const roleShared = [...descriptionTerms].filter((word) => roleTerms.has(word))
    const roleKeywords = skill.keywords.filter((keyword) => roleText.includes(keyword.toLowerCase()))
    if (input.role.name && (roleShared.length || roleKeywords.length)) {
      evidence.role = true
      score += Math.min(2, Math.max(1, roleShared.length + roleKeywords.length))
      reasons.push('Rolle: ' + input.role.name)
    }
  }
  if (skill.scope === 'project' && input.project && skill.project === input.project) {
    score += 3
    reasons.push('Projekt: ' + input.project)
  }
  if (skill.compatibility?.providers?.length && input.provider && skill.compatibility.providers.includes(input.provider)) {
    score += 1
    reasons.push('Anbieter: ' + input.provider)
  }
  score += skill.origin === 'own' ? 1 : 0
  reasons.push('Herkunft: ' + (skill.origin === 'own' ? 'eigener Skill' : skill.origin === 'bundled' ? 'mitgeliefert' : 'unbekannt') + ' · Version ' + skill.version)
  return { score, reasons, evidence }
}

function selectedSkillOf(candidate: Candidate): SelectedSkill {
  const skill = candidate.skill
  const requiredRights = [...(skill.compatibility?.rights ?? [])]
  const requiredProviders = [...(skill.compatibility?.providers ?? [])]
  const tools = [...(skill.compatibility?.tools ?? [])]
  return {
    id: skill.id,
    name: skill.name,
    description: skill.description,
    version: skill.version,
    revision: skill.revision,
    ...(skill.category !== undefined ? { category: skill.category } : {}),
    ...(skill.purpose !== undefined ? { purpose: skill.purpose } : {}),
    ...(skill.scope !== undefined ? { scope: skill.scope } : {}),
    ...(skill.project !== undefined ? { project: skill.project } : {}),
    ...(skill.origin !== undefined ? { origin: skill.origin } : {}),
    score: candidate.score,
    manual: candidate.manual,
    reasons: candidate.reasons,
    content: skill.body,
    contextChars: candidate.contextChars,
    estimatedTokens: candidate.estimatedTokens,
    requiredRights,
    requiredProviders,
    tools,
    capabilities: skillCapabilities(skill),
  }
}

/** Bewertet den Katalog lokal, wählt passende Skills aus und liefert Begründungen und Grenzen. */
export function selectSkillsForTask(catalog: Skill[], input: SkillSelectionInput = {}): SkillSelection {
  const auto = input.auto !== false
  const maxChars = Math.max(1, Math.floor(input.maxContextChars ?? skillSelectionMaxChars))
  const maxSkills = Math.min(skillSelectionMaxSkills, Math.max(1, Math.floor(input.maxSkills ?? skillSelectionMaxSkills)))
  const manualIds = uniqueStrings((input.manualIds ?? []).filter((id) => typeof id === 'string'))
  const manualSet = new Set(manualIds)
  const excludedIds = new Set((input.excludedIds ?? []).filter((id) => typeof id === 'string'))
  const taskText = taskTextOf(input)
  const analysis = analyzeTaskText(taskText)
  const taskWords = words(taskText)
  const warnings = new Set<string>()
  const excluded: SkillExclusion[] = []
  const candidates: Candidate[] = []
  const seen = new Set<string>()
  const providerStatus =
    input.provider && input.providers ? input.providers[input.provider] : undefined
  const providerUnavailable =
    !!input.provider && !!input.providers && (!providerStatus || !providerStatus.ready)

  for (const skill of catalog) {
    const manual = manualSet.has(skill.id)
    if (seen.has(skill.id)) {
      if (manual || auto) excluded.push(exclusionOf(skill, skill.id, 'duplicate-id', 'Doppelte Kennung im Katalog'))
      continue
    }
    seen.add(skill.id)
    if (!auto && !manual) continue
    if (!manual && excludedIds.has(skill.id)) {
      excluded.push(exclusionOf(skill, skill.id, 'excluded-by-user', 'Vom Nutzer ausgeschlossen'))
      continue
    }
    if (skill.status && skill.status !== 'active') {
      excluded.push(exclusionOf(skill, skill.id, 'inactive', 'Skill ist nicht aktiv (' + skill.status + ')'))
      continue
    }
    const manipulation = detectManipulation(skill)
    if (manipulation.length) {
      excluded.push(exclusionOf(skill, skill.id, 'suspicious', 'Verdächtiger Inhalt: ' + manipulation.join(', ')))
      warnings.add(skill.id + ': verdächtiger Inhalt erkannt und nicht verwendet.')
      continue
    }
    const requiredProviders = skill.compatibility?.providers ?? []
    if (requiredProviders.length) {
      if (!input.provider) {
        excluded.push(exclusionOf(skill, skill.id, 'provider-unknown', 'Anbieter nicht angegeben; Anbieterprüfung nötig'))
        continue
      }
      if (!requiredProviders.includes(input.provider)) {
        excluded.push(exclusionOf(skill, skill.id, 'provider', 'Nicht für Anbieter ' + input.provider + ' freigegeben'))
        continue
      }
    }
    const requiredRights = skill.compatibility?.rights ?? []
    if (requiredRights.length) {
      if (!input.allowedRights) {
        excluded.push(
          exclusionOf(skill, skill.id, 'rights', 'Benötigte Rechte nicht freigegeben: ' + requiredRights.join(', ')),
        )
        continue
      }
      const missing = requiredRights.filter((right) => !input.allowedRights!.includes(right))
      if (missing.length) {
        excluded.push(exclusionOf(skill, skill.id, 'rights', 'Benötigte Rechte fehlen: ' + missing.join(', ')))
        continue
      }
    }
    if (skill.scope === 'project' && (!input.project || skill.project !== input.project)) {
      excluded.push(
        exclusionOf(
          skill,
          skill.id,
          'project',
          input.project ? 'Projekt passt nicht (' + skill.project + ')' : 'Projektgebundener Skill ohne Projektkontext',
        ),
      )
      continue
    }
    if (providerUnavailable) {
      excluded.push(
        exclusionOf(skill, skill.id, 'model-unavailable', 'Modell nicht verfügbar: ' + input.provider),
      )
      continue
    }
    const skillCats = skillCategories(skill)
    const capabilities = skillCapabilities(skill)
    if (
      input.modelCapabilities &&
      capabilities.some((capability) => !input.modelCapabilities!.includes(capability))
    ) {
      const missing = capabilities.filter((capability) => !input.modelCapabilities!.includes(capability))
      excluded.push(
        exclusionOf(skill, skill.id, 'model-capability', 'Modellfähigkeit fehlt: ' + missing.join(', ')),
      )
      continue
    }
    if (
      !skillCompatible(skill, {
        ...(input.provider ? { provider: input.provider } : {}),
        ...(input.allowedRights ? { allowedRights: input.allowedRights } : {}),
        ...(input.project !== undefined ? { project: input.project } : {}),
      })
    ) {
      excluded.push(exclusionOf(skill, skill.id, 'provider', 'Nicht mit dem Modellkontext kompatibel'))
      continue
    }
    const { score, reasons, evidence } = evaluateScore(
      skill,
      input,
      taskText,
      analysis.categories,
      skillCats,
      taskWords,
      manual,
    )
    const meaningful =
      evidence.category || evidence.description || evidence.role || evidence.strongKeyword
    if (!manual && (score <= 0 || !meaningful)) continue
    const contextChars = skill.body.length
    candidates.push({
      skill,
      manual,
      manualIndex: manual ? manualIds.indexOf(skill.id) : Number.MAX_SAFE_INTEGER,
      score,
      reasons,
      contextChars,
      estimatedTokens: Math.ceil(contextChars / 4),
    })
  }
  for (const id of manualIds) {
    if (!seen.has(id)) {
      excluded.push(exclusionOf(undefined, id, 'missing', 'Skill fehlt oder ist nicht aktiv'))
      warnings.add(id + ': manuell gewählter Skill fehlt oder ist nicht aktiv.')
    }
  }

  const manualCandidates = candidates.filter((c) => c.manual).sort(compareCandidate)
  const autoCandidates = candidates.filter((c) => !c.manual).sort(compareCandidate)
  const ordered = [...manualCandidates, ...autoCandidates]
  const selectedCandidates: Candidate[] = []
  const candidateExclusions = new Map<string, { code: SkillExclusionCode; reason: string }>()
  const conflicts: SkillConflict[] = []
  let usedChars = 0
  for (const candidate of ordered) {
    const { skill } = candidate
    if (!candidate.manual && excludedIds.has(skill.id)) {
      candidateExclusions.set(skill.id, { code: 'excluded-by-user', reason: 'Vom Nutzer ausgeschlossen' })
      excluded.push(exclusionOf(skill, skill.id, 'excluded-by-user', 'Vom Nutzer ausgeschlossen'))
      continue
    }
    let conflict: SkillConflict | undefined
    for (const kept of selectedCandidates) {
      const reason = conflictReason(kept.skill, skill)
      if (reason) {
        conflict = { a: kept.skill.id, b: skill.id, reason }
        break
      }
    }
    if (conflict) {
      const reason = 'Widerspruch mit ' + conflict.a + ': ' + conflict.reason
      conflicts.push(conflict)
      candidateExclusions.set(skill.id, { code: 'conflict', reason })
      excluded.push(exclusionOf(skill, skill.id, 'conflict', reason))
      warnings.add(skill.id + ': ' + reason)
      continue
    }
    let duplicate: { id: string; reason: string } | undefined
    for (const kept of selectedCandidates) {
      const reason = duplicateReason(kept.skill, skill)
      if (reason) {
        duplicate = { id: kept.skill.id, reason }
        break
      }
    }
    if (duplicate) {
      const reason = 'Doppelte Anweisung zu ' + duplicate.id + ' (' + duplicate.reason + ')'
      candidateExclusions.set(skill.id, { code: 'duplicate', reason })
      excluded.push(exclusionOf(skill, skill.id, 'duplicate', reason))
      continue
    }
    if (selectedCandidates.length >= maxSkills) {
      const reason = 'Maximal ' + maxSkills + ' Skills pro Schritt'
      candidateExclusions.set(skill.id, { code: 'max', reason })
      excluded.push(exclusionOf(skill, skill.id, 'max', reason))
      continue
    }
    if (usedChars + candidate.contextChars > maxChars) {
      const reason = 'Kontextbudget überschritten (' + (usedChars + candidate.contextChars) + ' > ' + maxChars + ' Zeichen)'
      candidateExclusions.set(skill.id, { code: 'budget', reason })
      excluded.push(exclusionOf(skill, skill.id, 'budget', reason))
      warnings.add(skill.id + ': ' + reason)
      continue
    }
    usedChars += candidate.contextChars
    selectedCandidates.push(candidate)
  }

  const selectedSet = new Set(selectedCandidates.map((c) => c.skill.id))
  const selected = selectedCandidates.map(selectedSkillOf)
  const ranking: RankedSkill[] = [...candidates]
    .sort(compareCandidate)
    .map((candidate) => {
      const base = selectedSkillOf(candidate)
      const failure = candidateExclusions.get(candidate.skill.id)
      return failure
        ? { ...base, selected: false, exclusion: failure.reason }
        : { ...base, selected: selectedSet.has(candidate.skill.id) }
    })
  const taskCategories = analysis.categories.map((hit) => hit.category)
  const skillNeed = selected.map((skill) => ({
    id: skill.id,
    version: skill.version,
    revision: skill.revision,
    capabilities: skill.capabilities,
    providers: skill.requiredProviders,
    tools: skill.tools,
    rights: skill.requiredRights,
  }))
  const providerList = uniqueStrings([
    ...selected.flatMap((skill) => skill.requiredProviders),
    ...(input.provider && selected.some((skill) => skill.requiredProviders.length) ? [input.provider] : []),
  ]) as Provider[]
  const modelRequirements: SkillModelRequirements = {
    taskCategories,
    requiredCapabilities: uniqueStrings([
      ...taskCategories.map((category) => capabilityByCategory[category]),
      ...selected.flatMap((skill) => skill.capabilities),
    ]),
    providers: providerList,
    tools: uniqueStrings(selected.flatMap((skill) => skill.tools)),
    rights: uniqueStrings(selected.flatMap((skill) => skill.requiredRights)) as Right[],
    contextChars: usedChars,
    estimatedTokens: Math.ceil(usedChars / 4),
    maxContextChars: maxChars,
    skills: skillNeed,
  }
  const appliedManual = selected.filter((skill) => skill.manual).map((skill) => skill.id)
  const fingerprint = selectionFingerprint({
    auto,
    taskCategories,
    manualIds,
    excludedIds: [...excludedIds],
    maxChars,
    maxSkills,
    selected: selected.map((skill) => ({
      id: skill.id,
      version: skill.version,
      revision: skill.revision,
      content: skill.content,
    })),
  })
  return {
    format: 'nexus-skill-selection',
    version: 1,
    fingerprint,
    auto,
    task: analysis,
    selected,
    ranking,
    excluded,
    conflicts,
    warnings: [...warnings],
    budget: {
      maxChars,
      usedChars,
      estimatedTokens: Math.ceil(usedChars / 4),
      maxSkills,
    },
    manual: { requested: manualIds, applied: appliedManual },
    modelRequirements,
  }
}

/** Kurze Rangfolge für Anzeigen und Prüfungen. */
export function rankingSummary(selection: SkillSelection) {
  return selection.ranking.map((skill) => ({
    id: skill.id,
    version: skill.version,
    score: skill.score,
    selected: skill.selected,
    reasons: skill.reasons,
    ...(skill.exclusion ? { exclusion: skill.exclusion } : {}),
  }))
}

export { primaryCategory }
