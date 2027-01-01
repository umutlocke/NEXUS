import {
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
  type Stats,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  buildSkillText,
  parseSkillText,
  skillData,
  skillId,
  skillMaxBytes,
  skillMaxItems,
  skillMaxPackageBytes,
  skillVersion,
  type Skill,
  type SkillData,
  type SkillMeta,
} from '../shared/skills'
import { safeExport } from '../shared/secrets'
import {
  skillHash,
  skillMaxHistory,
  skillStateFile,
  skillStateFormat,
  type SkillDuplicateRequest,
  type SkillEntry,
  type SkillExportResult,
  type SkillHistoryEntry,
  type SkillImportApplyRequest,
  type SkillImportItem,
  type SkillImportPreview,
  type SkillImportResult,
  type SkillLibraryView,
  type SkillOrigin,
  type SkillSaveRequest,
  type SkillStatus,
  type SkillStatusRequest,
} from '../shared/skill-editor'

export const skillStateMaxBytes = 64 * 1024
export const skillHistoryMaxBytes = 16 * 1024
const maxImportChars = 2 * skillMaxPackageBytes
const historyName = /^\d{14}-[a-f0-9]{12}(?:-\d+)?\.json$/
export const skillMaxInventory = 100

const stateSchema = z
  .strictObject({
    format: z.literal(skillStateFormat),
    version: z.literal(1),
    installation: z.uuid(),
    disabled: z
      .array(skillId)
      .max(500)
      .refine((ids) => new Set(ids).size === ids.length, 'Doppelte Kennung im Zustand.'),
  })
  .strict()
type State = z.infer<typeof stateSchema>

const historySchema = z.strictObject({
  format: z.literal('nexus-skill-version'),
  formatVersion: z.literal(1),
  id: skillId,
  revision: skillHash,
  version: skillVersion,
  savedAt: z.int().min(0).max(4102444800000),
  reason: z.enum(['save', 'restore', 'import']),
  text: z.string().min(1).max(skillMaxBytes),
})

function sha256(text: string) {
  return createHash('sha256').update(text).digest('hex')
}

/** Gleiche Prüfsumme wie J11 für das Austauschpaket. */
export function exchangeSkillRevision(
  id: string,
  version: string,
  data: { name: string; description: string; keywords: string[]; body: string },
) {
  return sha256(JSON.stringify([id, version, data.name, data.description, data.keywords, data.body]))
}

function baseData(skill: Pick<Skill, 'name' | 'description' | 'keywords' | 'body'>) {
  return {
    name: skill.name,
    description: skill.description,
    keywords: skill.keywords,
    body: skill.body,
  }
}

// Strenges Schema des J11-Pakets (nexus-exchange, Version 1). Nur Skills werden übernommen.
const j11Date = z.int().min(0).max(4102444800000)
const j11Text = (min: number, max: number) => z.string().trim().min(min).max(max)
const j11Origin = z.strictObject({ installation: z.uuid(), project: z.uuid().nullable() })
const j11SkillData = z.strictObject({
  name: j11Text(1, 64),
  description: j11Text(1, 200),
  keywords: z.array(j11Text(2, 40)).max(12),
  body: j11Text(1, 4000),
})
const j11KnowledgeData = z.strictObject({
  title: j11Text(1, 140),
  body: j11Text(1, 64000),
  summary: j11Text(0, 4000),
  source: j11Text(0, 1200),
  tags: z.array(j11Text(1, 48)).max(25),
  scope: z.enum(['Projekt', 'Präferenzen', 'Entscheidung']),
})
const j11SkillItem = z.strictObject({
  kind: z.literal('skill'),
  id: skillId,
  version: skillVersion,
  updated: j11Date,
  revision: skillHash,
  origin: j11Origin,
  data: j11SkillData,
})
const j11KnowledgeItem = z.strictObject({
  kind: z.literal('knowledge'),
  id: z.uuid(),
  version: z.int().min(1).max(1000000000),
  updated: j11Date,
  revision: skillHash,
  origin: j11Origin,
  data: j11KnowledgeData,
})
const j11PackageSchema = z.strictObject({
  format: z.literal('nexus-exchange'),
  version: z.literal(1),
  exportedAt: j11Date,
  project: z.uuid().nullable(),
  items: z
    .array(z.discriminatedUnion('kind', [j11KnowledgeItem, j11SkillItem]))
    .min(1)
    .max(skillMaxItems)
    .refine(
      (items) => new Set(items.map((item) => item.kind + ':' + item.id)).size === items.length,
      'Doppelte Einträge im Paket.',
    ),
})

function validateSkill(input: unknown): SkillData {
  const parsed = skillData.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw Error(
      'Ungültiger Skill: ' +
        (issue?.path.join('.') || 'Eingabe') +
        ' – ' +
        (issue?.message || 'Prüfung fehlgeschlagen.'),
    )
  }
  return parsed.data
}

function compareVersion(a: string, b: string) {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] - right[i]
  return 0
}

function isDir(path: string) {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Verknüpfung oder Sonderordner gesperrt.')
  return stat
}

function ensureDir(path: string) {
  const stat = isDir(path)
  if (stat) return
  mkdirSync(path, { mode: 0o700 })
  if (!isDir(path)) throw Error('Ordner konnte nicht angelegt werden.')
}

function readTextFile(path: string, max: number) {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1)
    throw Error('Verknüpfung oder Sonderdatei gesperrt.')
  if (stat.size > max) throw Error('Datei ist zu groß.')
  const raw = readFileSync(path)
  const text = new TextDecoder('utf-8', { fatal: true }).decode(raw)
  if (text.length > max) throw Error('Datei ist zu groß.')
  return text
}

function writeAtomic(path: string, text: string) {
  ensureDir(dirname(path))
  const existing = lstatSync(path, { throwIfNoEntry: false })
  if (existing && (!existing.isFile() || existing.isSymbolicLink() || existing.nlink !== 1))
    throw Error('Verknüpfung oder Sonderdatei gesperrt.')
  const tmp = join(dirname(path), '.nexus-' + randomUUID())
  const fd = openSync(tmp, 'wx', 0o600)
  try {
    try {
      writeFileSync(fd, text)
    } finally {
      closeSync(fd)
    }
    renameSync(tmp, path)
  } catch (error) {
    try {
      unlinkSync(tmp)
    } catch {}
    throw error
  }
}

/** Shared strict schema for the skill state file (app and backup). */
export function decodeSkillState(raw: string): State {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw Error('Skill-Zustand ist beschädigt.')
  }
  const parsed = stateSchema.safeParse(value)
  if (!parsed.success) throw Error('Skill-Zustand hat ungültige Felder.')
  return parsed.data
}

/** Shared strict schema and checksum for one saved skill version. */
export function decodeSkillHistory(raw: string, id: string) {
  const parsed = historySchema.parse(JSON.parse(raw))
  if (parsed.id !== id) throw Error('Skill-Verlauf passt nicht zum Skill.')
  if (sha256(parsed.text) !== parsed.revision) throw Error('Prüfsumme im Skill-Verlauf stimmt nicht.')
  if (parseSkillText(parsed.text).meta.id !== id) throw Error('Skill-Verlauf passt nicht zum Skill.')
  return parsed
}

function entryFrom(
  parsed: ReturnType<typeof parseSkillText>,
  revision: string,
  origin: SkillOrigin,
  status: SkillStatus,
  stat: Stats,
): SkillEntry {
  return {
    ...parsed.meta,
    body: parsed.body,
    revision,
    origin,
    status,
    updated: Math.round(stat.mtimeMs),
    created: Math.round(stat.birthtimeMs || stat.mtimeMs),
    size: stat.size,
  }
}

export class SkillLibrary {
  private readonly ownRoot: string
  private readonly archiveRoot: string
  private readonly historyRoot: string
  private readonly statePath: string
  /** Parsed files by path. Every refresh of the window asks for the catalog. */
  private files = new Map<string, { stamp: string; entry: SkillEntry }>()
  private pending = new Map<
    string,
    {
      createdAt: number
      fingerprint: string
      format: 'skill' | 'nexus-exchange'
      exportedAt: number | null
      origin: { installation: string; project: string | null } | null
      project: string | null
      notes: string[]
      items: SkillImportItem[]
    }
  >()

  constructor(
    private readonly profileDir: string,
    private readonly bundledRoot: string,
  ) {
    this.ownRoot = join(profileDir, 'skills')
    this.archiveRoot = join(profileDir, 'skill-archive')
    this.historyRoot = join(profileDir, 'skill-history')
    this.statePath = join(profileDir, skillStateFile)
  }

  private loadState(): State {
    const raw = readTextFile(this.statePath, skillStateMaxBytes)
    if (raw === null) {
      const state: State = {
        format: skillStateFormat,
        version: 1,
        installation: randomUUID(),
        disabled: [],
      }
      this.saveState(state)
      return state
    }
    return decodeSkillState(raw)
  }

  private saveState(state: State) {
    const canonical: State = {
      format: skillStateFormat,
      version: 1,
      installation: state.installation,
      disabled: [...new Set(state.disabled)].sort(),
    }
    writeAtomic(this.statePath, JSON.stringify(canonical) + '\n')
  }

  private setDisabled(id: string, disabled: boolean): State {
    const state = this.loadState()
    const set = new Set(state.disabled)
    if (disabled) set.add(id)
    else set.delete(id)
    state.disabled = [...set]
    this.saveState(state)
    return state
  }

  private scanRoot(
    root: string,
    origin: SkillOrigin,
    status: (id: string) => SkillStatus,
    missing: string,
  ): { skills: SkillEntry[]; rejected: string[] } {
    const skills: SkillEntry[] = []
    const rejected: string[] = []
    try {
      if (!isDir(root)) {
        if (origin === 'bundled') rejected.push(missing)
        return { skills, rejected }
      }
      const dirs = readdirSync(root).sort()
      if (dirs.length > 200) rejected.push('Zu viele Einträge im Skill-Ordner.')
      for (const dir of dirs.slice(0, 200)) {
        try {
          if (!skillId.safeParse(dir).success) throw Error()
          const folder = join(root, dir)
          if (!isDir(folder)) throw Error()
          const path = join(folder, 'SKILL.md')
          const before = lstatSync(path)
          const stamp = [before.mtimeMs, before.ctimeMs, before.size, before.ino].join()
          const known = this.files.get(path)
          if (known?.stamp === stamp && before.isFile() && before.nlink === 1) {
            skills.push({ ...known.entry, origin, status: status(dir) })
            continue
          }
          const raw = readTextFile(path, skillMaxBytes)
          if (raw === null) throw Error()
          const parsed = parseSkillText(raw)
          if (parsed.meta.id !== dir) throw Error()
          const entry = entryFrom(parsed, sha256(parsed.text), origin, status(dir), lstatSync(path))
          this.files.set(path, { stamp, entry })
          skills.push(entry)
        } catch {
          rejected.push(dir)
        }
      }
    } catch {
      rejected.push(origin === 'bundled' ? missing : 'Skill-Ordner gesperrt')
    }
    return { skills, rejected }
  }

  private all() {
    const state = this.loadState()
    const disabled = new Set(state.disabled)
    const bundled = this.scanRoot(
      this.bundledRoot,
      'bundled',
      (id) => (disabled.has(id) ? 'disabled' : 'active'),
      'Katalog fehlt',
    )
    const own = this.scanRoot(
      this.ownRoot,
      'own',
      (id) => (disabled.has(id) ? 'disabled' : 'active'),
      'Eigene Skills fehlen',
    )
    const rejected = [...bundled.rejected, ...own.rejected]
    const bundledIds = new Set(bundled.skills.map((skill) => skill.id))
    const ownSkills = own.skills.filter((skill) => {
      if (bundledIds.has(skill.id)) {
        rejected.push('Doppelte Kennung: ' + skill.id)
        return false
      }
      return true
    })
    const archive = this.scanRoot(this.archiveRoot, 'own', () => 'archived', 'Archiv fehlt')
    const seen = new Set([...bundledIds, ...ownSkills.map((skill) => skill.id)])
    const archived = archive.skills.filter((skill) => {
      if (seen.has(skill.id)) {
        rejected.push('Doppelte Kennung im Archiv: ' + skill.id)
        return false
      }
      seen.add(skill.id)
      return true
    })
    const skills = [...bundled.skills, ...ownSkills, ...archived].sort(
      (a, b) =>
        a.id.localeCompare(b.id) ||
        a.origin.localeCompare(b.origin) ||
        a.status.localeCompare(b.status),
    )
    return { skills, rejected, state, archiveRejected: archive.rejected }
  }

  inventory(): SkillLibraryView {
    const { skills, rejected, archiveRejected } = this.all()
    return { skills, rejected: [...rejected, ...archiveRejected.filter((name) => name !== 'Archiv fehlt')] }
  }

  /** A damaged state must not stop the whole app. Without it nobody knows what was disabled. */
  runtime(): { skills: Skill[]; rejected: string[] } {
    let view: SkillLibraryView
    try {
      view = this.inventory()
    } catch (error) {
      return { skills: [], rejected: [error instanceof Error ? error.message : String(error)] }
    }
    const { skills, rejected } = view
    return {
      skills: skills
        .filter((skill) => skill.status === 'active')
        .map((entry) => {
          const { updated: _updated, created: _created, size: _size, ...skill } = entry
          return skill
        }),
      rejected,
    }
  }

  read(id: string): SkillEntry {
    skillId.parse(id)
    const entry = this.inventory().skills.find((skill) => skill.id === id)
    if (!entry) throw Error('Skill fehlt.')
    return entry
  }

  private ownFile(id: string) {
    return join(this.ownRoot, id, 'SKILL.md')
  }
  private archiveFile(id: string) {
    return join(this.archiveRoot, id, 'SKILL.md')
  }

  private writeNewOwn(data: SkillData) {
    const text = buildSkillText(data)
    ensureDir(this.ownRoot)
    const dir = join(this.ownRoot, data.id)
    if (lstatSync(dir, { throwIfNoEntry: false })) throw Error('Skill-Ordner existiert bereits.')
    mkdirSync(dir, { mode: 0o700 })
    if (!isDir(dir)) throw Error('Skill-Ordner konnte nicht angelegt werden.')
    writeAtomic(join(dir, 'SKILL.md'), text)
  }

  save(input: SkillSaveRequest): SkillEntry {
    const draft = validateSkill(input.draft)
    if (input.mode === 'create') {
      const { skills, state } = this.all()
      if (skills.some((skill) => skill.id === draft.id))
        throw Error('Kennung ist bereits vergeben: ' + draft.id)
      if (skills.length >= skillMaxInventory) throw Error('Maximal 100 Skills im Profil.')
      if (existsSync(join(this.archiveRoot, draft.id)) || existsSync(join(this.ownRoot, draft.id)))
        throw Error('Kennung ist bereits vergeben: ' + draft.id)
      this.writeNewOwn(draft)
      if (state.disabled.includes(draft.id)) this.setDisabled(draft.id, false)
      return this.read(draft.id)
    }
    const current = this.inventory().skills.find((skill) => skill.id === draft.id)
    if (!current) throw Error('Skill fehlt.')
    if (current.origin !== 'own') throw Error('Mitgelieferter Skill kann nicht bearbeitet werden. Bitte duplizieren.')
    if (current.status === 'archived')
      throw Error('Archivierten Skill zuerst wiederherstellen, bevor er bearbeitet wird.')
    if (!input.expectedRevision || input.expectedRevision !== current.revision)
      throw Error('Skill wurde zwischenzeitlich geändert. Bitte neu laden.')
    if (draft.version === current.version)
      throw Error('Version muss sich ändern (neue Version z. B. ' + nextVersion(current.version) + ').')
    if (compareVersion(draft.version, current.version) < 0)
      throw Error('Neue Version muss höher als ' + current.version + ' sein.')
    const oldText = readTextFile(this.ownFile(draft.id), skillMaxBytes)
    if (oldText === null) throw Error('Skill-Datei fehlt.')
    const oldParsed = parseSkillText(oldText)
    this.saveSnapshot(draft.id, oldParsed.text, 'save')
    writeAtomic(this.ownFile(draft.id), buildSkillText(draft))
    return this.read(draft.id)
  }

  duplicate(input: SkillDuplicateRequest): SkillEntry {
    const source = this.read(input.id)
    const { skills } = this.all()
    if (skills.some((skill) => skill.id === input.newId))
      throw Error('Kennung ist bereits vergeben: ' + input.newId)
    if (skills.length >= skillMaxInventory) throw Error('Maximal 100 Skills im Profil.')
    if (existsSync(join(this.ownRoot, input.newId)) || existsSync(join(this.archiveRoot, input.newId)))
      throw Error('Kennung ist bereits vergeben: ' + input.newId)
    const copy: SkillData = validateSkill({
      id: input.newId,
      name: (source.name + ' (Kopie)').slice(0, 64).trim(),
      description: source.description,
      version: '1.0.0',
      keywords: [...source.keywords],
      ...(source.category !== undefined ? { category: source.category } : {}),
      ...(source.purpose !== undefined ? { purpose: source.purpose } : {}),
      ...(source.scope !== undefined ? { scope: source.scope } : {}),
      ...(source.project !== undefined ? { project: source.project } : {}),
      ...(source.compatibility !== undefined
        ? {
            compatibility: {
              ...(source.compatibility.providers ? { providers: [...source.compatibility.providers] } : {}),
              ...(source.compatibility.rights ? { rights: [...source.compatibility.rights] } : {}),
              ...(source.compatibility.tools ? { tools: [...source.compatibility.tools] } : {}),
            },
          }
        : {}),
      body: source.body,
    })
    this.writeNewOwn(copy)
    this.setDisabled(copy.id, false)
    return this.read(copy.id)
  }

  status(input: SkillStatusRequest): SkillEntry {
    const entry = this.read(input.id)
    if (input.expectedRevision !== entry.revision)
      throw Error('Skill wurde zwischenzeitlich geändert. Bitte neu laden.')
    if (input.action === 'disable') {
      if (entry.status === 'archived') throw Error('Archivierten Skill zuerst wiederherstellen.')
      if (entry.status === 'disabled') throw Error('Skill ist bereits deaktiviert.')
      this.setDisabled(entry.id, true)
      return this.read(entry.id)
    }
    if (input.action === 'enable') {
      if (entry.status !== 'disabled') throw Error('Skill ist nicht deaktiviert.')
      this.setDisabled(entry.id, false)
      return this.read(entry.id)
    }
    if (input.action === 'archive') {
      if (entry.origin !== 'own') throw Error('Mitgelieferte Skills können nicht archiviert werden.')
      if (entry.status === 'archived') throw Error('Skill ist bereits archiviert.')
      const dir = join(this.ownRoot, entry.id)
      const files = readdirSync(dir)
      if (files.length !== 1 || files[0] !== 'SKILL.md')
        throw Error('Skill-Ordner enthält fremde Dateien und bleibt unverändert.')
      const archiveDir = join(this.archiveRoot, entry.id)
      if (lstatSync(archiveDir, { throwIfNoEntry: false }))
        throw Error('Im Archiv besteht bereits ein Eintrag mit dieser Kennung.')
      ensureDir(this.archiveRoot)
      mkdirSync(archiveDir, { mode: 0o700 })
      if (!isDir(archiveDir)) throw Error('Archivordner konnte nicht angelegt werden.')
      renameSync(join(dir, 'SKILL.md'), join(archiveDir, 'SKILL.md'))
      rmdirSync(dir)
      this.setDisabled(entry.id, false)
      return this.read(entry.id)
    }
    if (entry.origin !== 'own') throw Error('Mitgelieferte Skills können nicht aus dem Archiv geholt werden.')
    if (entry.status !== 'archived') throw Error('Skill ist nicht archiviert.')
    const { skills } = this.all()
    if (skills.some((skill) => skill.id === entry.id && skill.status !== 'archived'))
      throw Error('Kennung ist bereits im aktiven Bestand vergeben.')
    const archiveDir = join(this.archiveRoot, entry.id)
    const files = readdirSync(archiveDir)
    if (files.length !== 1 || files[0] !== 'SKILL.md')
      throw Error('Archivordner enthält fremde Dateien und bleibt unverändert.')
    const dir = join(this.ownRoot, entry.id)
    if (lstatSync(dir, { throwIfNoEntry: false })) throw Error('Skill-Ordner existiert bereits.')
    ensureDir(this.ownRoot)
    mkdirSync(dir, { mode: 0o700 })
    if (!isDir(dir)) throw Error('Skill-Ordner konnte nicht angelegt werden.')
    renameSync(join(archiveDir, 'SKILL.md'), join(dir, 'SKILL.md'))
    rmdirSync(archiveDir)
    this.setDisabled(entry.id, true)
    return this.read(entry.id)
  }

  private historyDir(id: string) {
    return join(this.historyRoot, id)
  }

  private snapshots(id: string) {
    const dir = this.historyDir(id)
    const entries: Array<SkillHistoryEntry & { text: string }> = []
    try {
      if (!isDir(dir)) return entries
      for (const name of readdirSync(dir).sort()) {
        if (!historyName.test(name)) continue
        try {
          const raw = readTextFile(join(dir, name), skillHistoryMaxBytes)
          if (raw === null) continue
          const parsed = decodeSkillHistory(raw, id)
          entries.push({
            revision: parsed.revision,
            version: parsed.version,
            savedAt: parsed.savedAt,
            reason: parsed.reason,
            size: Buffer.byteLength(parsed.text),
            text: parsed.text,
          })
        } catch {
          // Defekte oder fremde Dateien werden nicht als Version angeboten.
        }
      }
    } catch {
      return []
    }
    return entries.sort((a, b) => b.savedAt - a.savedAt)
  }

  private saveSnapshot(id: string, text: string, reason: SkillHistoryEntry['reason']) {
    const parsed = parseSkillText(text)
    if (parsed.meta.id !== id) throw Error('Version passt nicht zum Skill.')
    const revision = sha256(parsed.text)
    const savedAt = Date.now()
    const dir = this.historyDir(id)
    ensureDir(this.historyRoot)
    ensureDir(dir)
    let name = String(savedAt).padStart(14, '0') + '-' + revision.slice(0, 12)
    let target = join(dir, name + '.json')
    for (let n = 1; lstatSync(target, { throwIfNoEntry: false }); n++) {
      if (n > 50) throw Error('Zu viele Sicherungen für diesen Skill.')
      name = String(savedAt).padStart(14, '0') + '-' + revision.slice(0, 12) + '-' + n
      target = join(dir, name + '.json')
    }
    const record = {
      format: 'nexus-skill-version',
      formatVersion: 1,
      id,
      revision,
      version: parsed.meta.version,
      savedAt,
      reason,
      text: parsed.text,
    }
    writeAtomic(target, JSON.stringify(record) + '\n')
    const files = readdirSync(dir)
      .filter((file) => historyName.test(file))
      .sort()
    for (const old of files.slice(0, Math.max(0, files.length - skillMaxHistory)))
      try {
        unlinkSync(join(dir, old))
      } catch {}
  }

  history(id: string): SkillHistoryEntry[] {
    skillId.parse(id)
    return this.snapshots(id).map(({ text: _text, ...entry }) => entry)
  }

  restore(input: { id: string; revision: string; expectedRevision: string }): SkillEntry {
    skillId.parse(input.id)
    const entry = this.read(input.id)
    if (entry.origin !== 'own') throw Error('Mitgelieferte Skills haben keine eigene Versionsgeschichte.')
    if (entry.status === 'archived')
      throw Error('Archivierten Skill zuerst wiederherstellen, bevor eine Version gewählt wird.')
    if (input.expectedRevision !== entry.revision)
      throw Error('Skill wurde zwischenzeitlich geändert. Bitte neu laden.')
    const snapshot = this.snapshots(input.id).find((item) => item.revision === input.revision)
    if (!snapshot) throw Error('Version fehlt im Verlauf.')
    if (snapshot.revision === entry.revision) throw Error('Diese Version ist bereits aktiv.')
    const current = readTextFile(this.ownFile(input.id), skillMaxBytes)
    if (current === null) throw Error('Skill-Datei fehlt.')
    this.saveSnapshot(input.id, parseSkillText(current).text, 'restore')
    writeAtomic(this.ownFile(input.id), snapshot.text + '\n')
    return this.read(input.id)
  }

  exportText(input: { ids: string[]; format: 'skill' | 'package' }): SkillExportResult {
    const { skills, state } = this.all()
    const map = new Map(skills.map((skill) => [skill.id, skill]))
    const selected = input.ids.map((id) => {
      const entry = map.get(id)
      if (!entry) throw Error('Skill fehlt: ' + id)
      return entry
    })
    if (input.format === 'skill') {
      const entry = selected[0]
      const data = validateSkill({
        id: entry.id,
        name: entry.name,
        description: entry.description,
        version: entry.version,
        keywords: entry.keywords,
        ...(entry.category !== undefined ? { category: entry.category } : {}),
        ...(entry.purpose !== undefined ? { purpose: entry.purpose } : {}),
        ...(entry.scope !== undefined ? { scope: entry.scope } : {}),
        ...(entry.project !== undefined ? { project: entry.project } : {}),
        ...(entry.compatibility !== undefined ? { compatibility: entry.compatibility } : {}),
        body: entry.body,
      })
      const text = safeExport(buildSkillText(data))
      return { format: 'skill', filename: entry.id + '.SKILL.md', text, count: 1 }
    }
    if (selected.length > skillMaxItems) throw Error('Zu viele Skills im Paket.')
    const items = selected.map((entry) => {
      const data = baseData(entry)
      const revision = exchangeSkillRevision(entry.id, entry.version, data)
      return {
        kind: 'skill' as const,
        id: entry.id,
        version: entry.version,
        updated: entry.updated,
        revision,
        origin: { installation: state.installation, project: null },
        data,
      }
    })
    const packageJson = {
      format: 'nexus-exchange' as const,
      version: 1 as const,
      exportedAt: Date.now(),
      project: null,
      items,
    }
    const parsed = j11PackageSchema.safeParse(packageJson)
    if (!parsed.success) throw Error('Paket konnte nicht geprüft werden.')
    const text = safeExport(JSON.stringify(parsed.data))
    if (Buffer.byteLength(text) > skillMaxPackageBytes)
      throw Error('Paket ist zu groß (maximal 5 MiB).')
    return { format: 'package', filename: 'nexus-exchange.json', text, count: items.length }
  }

  private parseImport(text: string): {
    format: 'skill' | 'nexus-exchange'
    exportedAt: number | null
    origin: { installation: string; project: string | null } | null
    project: string | null
    notes: string[]
    items: Array<{
      id: string
      version: string
      updated: number
      revision: string
      source: 'skill' | 'nexus-exchange'
      skill: SkillData
    }>
  } {
    if (typeof text !== 'string') throw Error('Import ist kein Text.')
    if (text.length > maxImportChars || Buffer.byteLength(text) > skillMaxPackageBytes)
      throw Error('Importdatei ist zu groß (Grenze 5 MiB).')
    const clean = safeExport(text)
    const trimmed = clean.trim()
    if (!trimmed) throw Error('Import ist leer.')
    let raw: unknown
    let isJson = false
    if (trimmed.startsWith('{')) {
      try {
        raw = JSON.parse(trimmed)
        isJson = true
      } catch {
        // Eine einzelne SKILL.md beginnt ebenfalls mit ihrer JSON-Kopfzeile.
      }
    }
    if (isJson) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw Error('Ungültiges Paketformat: Objekt erwartet.')
      const record = raw as Record<string, unknown>
      if (record.format !== 'nexus-exchange') throw Error('Unbekanntes Importformat.')
      if (typeof record.version === 'number' && Number.isInteger(record.version) && record.version > 1)
        throw Error(
          'Paket stammt aus einer neueren NEXUS-Version (Version ' + record.version + '). NEXUS aktualisieren.',
        )
      const parsed = j11PackageSchema.safeParse(raw)
      if (!parsed.success) {
        const issue = parsed.error.issues[0]
        throw Error(
          'Ungültiges Paket: ' +
            (issue?.path.join('.') || 'Eingabe') +
            ' – ' +
            (issue?.message || 'Prüfung fehlgeschlagen.'),
        )
      }
      if (parsed.data.project !== null)
        throw Error(
          'Projektgebundenes J11-Paket wird abgewiesen: Die Projektbindung benötigt das J10-Projektmanifest und ist in diesem Stand nicht verfügbar.',
        )
      const skillItems = parsed.data.items.filter((item) => item.kind === 'skill')
      const knowledge = parsed.data.items.length - skillItems.length
      if (!skillItems.length) throw Error('Paket enthält keine Skills.')
      const notes: string[] = []
      if (knowledge > 0) notes.push(knowledge + ' Wissenseinträge werden nicht übernommen.')
      const items = skillItems.map((item) => {
        const data = validateSkill({
          id: item.id,
          name: item.data.name,
          description: item.data.description,
          version: item.version,
          keywords: item.data.keywords,
          body: item.data.body,
        })
        const revision = exchangeSkillRevision(item.id, item.version, baseData(data))
        if (revision !== item.revision)
          throw Error('Prüfsumme im Paket stimmt nicht: ' + item.id)
        buildSkillText(data)
        return {
          id: item.id,
          version: item.version,
          updated: item.updated,
          revision,
          source: 'nexus-exchange' as const,
          skill: data,
        }
      })
      return {
        format: 'nexus-exchange',
        exportedAt: parsed.data.exportedAt,
        origin: skillItems[0].origin,
        project: parsed.data.project,
        notes,
        items,
      }
    }
    if (Buffer.byteLength(trimmed) > skillMaxBytes)
      throw Error('Skill ist zu groß (maximal 8192 Bytes).')
    const parsed = parseSkillText(trimmed)
    const data = validateSkill(parsed.data)
    buildSkillText(data)
    const revision = exchangeSkillRevision(data.id, data.version, baseData(data))
    return {
      format: 'skill',
      exportedAt: null,
      origin: null,
      project: null,
      notes: [],
      items: [
        {
          id: data.id,
          version: data.version,
          updated: 0,
          revision,
          source: 'skill' as const,
          skill: data,
        },
      ],
    }
  }

  private fingerprint() {
    const { skills, state } = this.all()
    const list = skills
      .map((skill) => [skill.origin, skill.id, skill.status, skill.revision].join(':'))
      .sort()
    return sha256(JSON.stringify({ skills: list, disabled: [...state.disabled].sort() }))
  }

  importPreview(input: { text: string }): SkillImportPreview {
    const parsed = this.parseImport(input.text)
    const { skills } = this.all()
    const localById = new Map(skills.map((entry) => [entry.id, entry]))
    const items: SkillImportItem[] = parsed.items.map((incoming) => {
      const local = localById.get(incoming.id)
      if (!local) {
        return {
          id: incoming.id,
          status: 'new',
          revision: incoming.revision,
          version: incoming.version,
          updated: incoming.updated,
          source: incoming.source,
          skill: incoming.skill,
          local: null,
          replaceable: false,
        }
      }
      const localBase = baseData(local)
      const localExchangeRevision = exchangeSkillRevision(local.id, local.version, localBase)
      const duplicate =
        local.version === incoming.version && localExchangeRevision === incoming.revision
      return {
        id: incoming.id,
        status: duplicate ? 'duplicate' : 'conflict',
        revision: incoming.revision,
        version: incoming.version,
        updated: incoming.updated,
        source: incoming.source,
        skill: incoming.skill,
        local: {
          id: local.id,
          version: local.version,
          revision: localExchangeRevision,
          fileRevision: local.revision,
          name: local.name,
          description: local.description,
          keywords: local.keywords,
          body: local.body,
          status: local.status,
          origin: local.origin,
          updated: local.updated,
        },
        replaceable: local.origin === 'own' && local.status !== 'archived',
        ...(local.origin === 'bundled' ? { note: 'Mitgelieferter Skill kann nicht überschrieben werden.' } : {}),
        ...(local.status === 'archived'
          ? { note: 'Archivierter Skill kann nicht überschrieben werden.' }
          : {}),
      }
    })
    const counts = { new: 0, duplicate: 0, conflict: 0 }
    for (const item of items) counts[item.status]++
    const notes = [
      ...parsed.notes,
      'Importierte oder übernommene Skills werden deaktiviert angelegt und nicht automatisch aktiviert.',
    ]
    const reference = randomUUID()
    const now = Date.now()
    for (const [key, value] of this.pending)
      if (now - value.createdAt > 10 * 60 * 1000) this.pending.delete(key)
    while (this.pending.size >= 8) {
      const oldest = [...this.pending.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt)[0]
      if (oldest) this.pending.delete(oldest[0])
      else break
    }
    this.pending.set(reference, {
      createdAt: now,
      fingerprint: this.fingerprint(),
      format: parsed.format,
      exportedAt: parsed.exportedAt,
      origin: parsed.origin,
      project: parsed.project,
      notes,
      items,
    })
    return {
      reference,
      format: parsed.format,
      exportedAt: parsed.exportedAt,
      origin: parsed.origin,
      project: parsed.project,
      counts,
      items,
      notes,
    }
  }

  importApply(input: SkillImportApplyRequest): SkillImportResult {
    const pending = this.pending.get(input.reference)
    if (!pending || Date.now() - pending.createdAt > 10 * 60 * 1000) {
      this.pending.delete(input.reference)
      throw Error('Vorschau fehlt oder ist abgelaufen. Import erneut prüfen.')
    }
    this.pending.delete(input.reference)
    if (this.fingerprint() !== pending.fingerprint)
      throw Error('Bestand hat sich seit der Vorschau geändert. Import erneut prüfen.')
    const items = new Map(pending.items.map((item) => [item.id, item]))
    const decisions = new Map<string, SkillImportApplyRequest['decisions'][number]>()
    for (const decision of input.decisions) {
      const item = items.get(decision.id)
      if (!item) throw Error('Unbekannter Eintrag in Entscheidung: ' + decision.id)
      if (decision.revision !== item.revision)
        throw Error('Vorschau veraltet: Prüfsumme für ' + decision.id + ' stimmt nicht.')
      if (item.status === 'new' && decision.action === 'take')
        throw Error('Neuer Skill kann nicht überschrieben werden: ' + decision.id)
      if (item.status === 'duplicate' && decision.action !== 'keep')
        throw Error('Doppelter Skill wird nicht verändert: ' + decision.id)
      if (item.status === 'conflict' && decision.action === 'import')
        throw Error('Konflikt braucht die Wahl keep oder take: ' + decision.id)
      if (item.status === 'conflict' && decision.action === 'take' && !item.replaceable)
        throw Error('Skill kann nicht überschrieben werden: ' + decision.id)
      decisions.set(decision.id, decision)
    }
    const result: SkillImportResult = { imported: 0, updated: 0, kept: 0, duplicates: 0 }
    const state = this.loadState()
    let stateChanged = false
    const { skills, state: currentState } = this.all()
    if (state.installation !== currentState.installation) throw Error('Profilzustand ist widersprüchlich.')
    const activeIds = new Set(skills.map((skill) => skill.id))
    const newImports = pending.items.filter(
      (item) => item.status === 'new' && decisions.get(item.id)?.action === 'import',
    ).length
    if (skills.length + newImports > skillMaxInventory)
      throw Error('Maximal 100 Skills im Profil.')
    for (const item of pending.items) {
      const decision = decisions.get(item.id)
      if (item.status === 'new') {
        if (decision?.action === 'import') {
          if (activeIds.has(item.id)) throw Error('Kennung ist inzwischen vergeben: ' + item.id)
          this.writeNewOwn(item.skill)
          if (!state.disabled.includes(item.id)) {
            state.disabled.push(item.id)
            stateChanged = true
          }
          result.imported++
        } else result.kept++
      } else if (item.status === 'duplicate') {
        result.duplicates++
      } else if (item.status === 'conflict') {
        if (decision?.action === 'take') {
          const current = this.read(item.id)
          if (current.origin !== 'own' || current.status === 'archived')
            throw Error('Skill kann nicht überschrieben werden: ' + item.id)
          if (!item.replaceable) throw Error('Skill kann nicht überschrieben werden: ' + item.id)
          const oldText = readTextFile(this.ownFile(item.id), skillMaxBytes)
          if (oldText === null) throw Error('Skill-Datei fehlt: ' + item.id)
          this.saveSnapshot(item.id, parseSkillText(oldText).text, 'import')
          writeAtomic(this.ownFile(item.id), buildSkillText(item.skill))
          if (!state.disabled.includes(item.id)) {
            state.disabled.push(item.id)
            stateChanged = true
          }
          result.updated++
        } else result.kept++
      }
    }
    if (stateChanged) this.saveState(state)
    return result
  }
}

function nextVersion(version: string) {
  const [major, minor, patch] = version.split('.').map(Number)
  return `${major}.${minor}.${patch + 1}`
}
