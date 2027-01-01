import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  exchangeKnowledgeData,
  exchangeSkillData,
  exchangeSkillVersion,
  exchangeFormat,
  exchangeVersion,
  exchangeMaxBytes,
  exchangeMaxItems,
  exchangeMaxVersions,
  exchangePackage,
  type ExchangeDecision,
  type ExchangeImportPreview,
  type ExchangeImportResult,
  type ExchangeInventory,
  type ExchangeItem,
  type ExchangeKnowledgeData,
  type ExchangeLocalKnowledge,
  type ExchangeLocalSkill,
  type ExchangeOrigin,
  type ExchangePackage,
  type ExchangePreviewItem,
  type ExchangeProjectCheck,
  type ExchangeSkillData,
} from '../shared/exchange'
import type { Entry, Index, Note } from '../shared/memory'
import { skillId } from '../shared/skills'
import { clearName, clearText } from '../shared/text'
import { safeExport } from '../shared/secrets'
import type { Memory } from './memory'
import { ExchangeStore, type ExchangeState, type StoredSkill, type StoredSkillVersion } from './exchange-state'

const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')

export type ExchangeSkillSource = {
  id: string
  name: string
  description: string
  version: string
  keywords: string[]
  body: string
  updated: number
}

type LocalSkill = {
  id: string
  version: string
  updated: number
  revision: string
  data: ExchangeSkillData
  source: 'built-in' | 'imported'
  origin: ExchangeOrigin | null
  stored?: StoredSkill
}

type Pending = {
  items: ExchangePreviewItem[]
  fingerprint: string
  target: { projectStable: string | null; projectContext: boolean }
  blocked: boolean
}

type ImportTarget = { projectStable: string | null; projectContext: boolean }
type ExportInput = {
  notes: { id: string; version: number }[]
  skills: string[]
  projectStable: string | null
}

const uuidSchema = z.uuid()

/** Genau der übertragbare Ausschnitt; Verweise, Freigaben, Zuordnung und Archiv bleiben lokal. */
export function transferableNoteData(note: Note): ExchangeKnowledgeData {
  const result = exchangeKnowledgeData.safeParse({
    title: note.title,
    body: note.body,
    summary: note.summary,
    source: note.source,
    tags: note.tags,
    scope:
      note.scope === 'Präferenzen' || note.scope === 'Entscheidung' ? note.scope : 'Projekt',
  })
  if (!result.success) throw Error('Eintrag enthält nicht übertragbare Zeichen oder Felder.')
  return result.data
}

export function knowledgeRevision(data: ExchangeKnowledgeData): string {
  const value = exchangeKnowledgeData.parse(data)
  return sha256(
    JSON.stringify([
      value.title,
      value.body,
      value.summary,
      value.source,
      value.tags,
      value.scope,
    ]),
  )
}

export function skillRevision(item: { id: string; version: string; data: ExchangeSkillData }): string {
  const id = skillId.parse(item.id)
  const version = exchangeSkillVersion.parse(item.version)
  const data = exchangeSkillData.parse(item.data)
  return sha256(
    JSON.stringify([id, version, data.name, data.description, data.keywords, data.body]),
  )
}

function normalizeSkillData(data: ExchangeSkillData): ExchangeSkillData {
  const parsed = exchangeSkillData.safeParse(data)
  if (!parsed.success) throw Error('Skill enthält nicht übertragbare Zeichen oder Felder.')
  return parsed.data
}

function parseExchangeText(text: string): ExchangePackage {
  if (typeof text !== 'string' || Buffer.byteLength(text) > exchangeMaxBytes)
    throw Error('Austauschdatei ist zu groß (Grenze 5 MiB).')
  const checked = safeExport(text)
  let raw: unknown
  try {
    raw = JSON.parse(checked)
  } catch {
    throw Error('Austauschdatei ist kein gültiges JSON.')
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw Error('Ungültiges Austauschformat: Objekt erwartet.')
  const record = raw as Record<string, unknown>
  if (record.format !== exchangeFormat) throw Error('Unbekanntes Austauschformat.')
  if (typeof record.version === 'number' && Number.isInteger(record.version)) {
    if (record.version > exchangeVersion)
      throw Error(
        'Austauschdatei stammt aus einer neueren NEXUS-Version (Version ' +
          record.version +
          '). NEXUS aktualisieren.',
      )
    if (record.version !== exchangeVersion) throw Error('Ungültige Austauschversion.')
  } else throw Error('Ungültige Austauschversion.')
  const parsed = exchangePackage.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const where = issue?.path.length ? issue.path.join('.') + ' · ' : ''
    throw Error('Ungültiges Austauschformat: ' + where + (issue?.message ?? 'Ungültiger Inhalt.'))
  }
  for (const item of parsed.data.items) {
    const expected =
      item.kind === 'knowledge'
        ? knowledgeRevision(item.data)
        : skillRevision({ id: item.id, version: item.version, data: item.data })
    if (expected !== item.revision)
      throw Error('Prüfsumme eines Eintrags stimmt nicht. Datei unverändert verworfen.')
  }
  return parsed.data
}

export class Exchange {
  private pending = new Map<string, Pending>()
  private store: ExchangeStore

  constructor(
    private memory: Memory,
    dir: string,
    private loadSkills: () => ExchangeSkillSource[],
  ) {
    this.store = new ExchangeStore(dir)
  }

  private remember(key: string, value: Pending) {
    this.pending.set(key, value)
    while (this.pending.size > 32) {
      const first = this.pending.keys().next().value
      if (first === undefined) break
      this.pending.delete(first)
    }
  }

  private builtIns(): Map<string, LocalSkill> {
    const map = new Map<string, LocalSkill>()
    for (const source of this.loadSkills()) {
      const id = skillId.parse(source.id)
      const version = exchangeSkillVersion.parse(source.version)
      const data = normalizeSkillData({
        name: source.name,
        description: source.description,
        keywords: source.keywords,
        body: source.body,
      })
      const updated = Math.max(0, Math.floor(source.updated))
      if (!Number.isFinite(updated)) throw Error('Ungültiges Änderungsdatum im Skill-Katalog.')
      if (map.has(id)) throw Error('Doppelte Skill-Kennung im Katalog.')
      const revision = skillRevision({ id, version, data })
      map.set(id, { id, version, updated, revision, data, source: 'built-in', origin: null })
    }
    return map
  }

  private mergedSkills(state: ExchangeState): Map<string, LocalSkill> {
    const map = this.builtIns()
    for (const stored of state.skills) {
      const current = stored.versions.find((version) => version.revision === stored.current)
      if (!current) throw Error('Austauschbestand enthält eine ungültige Skill-Version.')
      map.set(stored.id, {
        id: stored.id,
        version: current.version,
        updated: current.updated,
        revision: current.revision,
        data: current.data,
        source: 'imported',
        origin: current.origin,
        stored,
      })
    }
    return map
  }

  private originOf(state: ExchangeState, id: string): ExchangeOrigin | null {
    return state.origins.find((entry) => entry.id === id)?.origin ?? null
  }

  private noteIndex(): Index[] {
    return [...this.memory.list({ archived: false }), ...this.memory.list({ archived: true })]
  }

  private fingerprint(): string {
    const state = this.store.load()
    const notes = this.noteIndex()
      .map((note) => note.id + ':' + note.version)
      .sort()
    const imported = state.skills.map((skill) => skill.id + ':' + skill.current).sort()
    const builtins = [...this.builtIns().values()].map((skill) => skill.id + ':' + skill.revision).sort()
    return sha256(JSON.stringify({ notes, imported, builtins }))
  }

  inventory(): ExchangeInventory {
    const state = this.store.load()
    const skills = [...this.mergedSkills(state).values()].map((skill) => ({
      id: skill.id,
      name: skill.data.name,
      description: skill.data.description,
      version: skill.version,
      updated: skill.updated,
      revision: skill.revision,
      source: skill.source,
      versions: skill.stored ? skill.stored.versions.length : 1,
      origin: skill.origin,
      body: skill.data.body,
    }))
    skills.sort((a, b) => a.id.localeCompare(b.id))
    return {
      installation: state.installation,
      notes: this.memory.list({ archived: false }).map((note) => ({
        id: note.id,
        title: note.title,
        version: note.version,
        updated: note.updated,
        scope: note.scope,
        tags: note.tags,
      })),
      skills,
    }
  }

  exportText(input: ExportInput): string {
    if (input.projectStable !== null && !uuidSchema.safeParse(input.projectStable).success)
      throw Error('Ungültige Projektkennung.')
    if (
      input.notes.length + input.skills.length < 1 ||
      input.notes.length + input.skills.length > exchangeMaxItems
    )
      throw Error('Zwischen 1 und 500 Einträge auswählen.')
    if (new Set(input.notes.map((note) => note.id)).size !== input.notes.length)
      throw Error('Doppelte Auswahl.')
    if (new Set(input.skills).size !== input.skills.length) throw Error('Doppelte Auswahl.')
    const state = this.store.load()
    const skills = this.mergedSkills(state)
    const items: ExchangeItem[] = []
    for (const ref of input.notes) {
      const note = this.memory.read(ref.id)
      if (note.version !== ref.version) throw Error('Auswahl wurde geändert. Bitte erneut prüfen.')
      if (note.archived) throw Error('Archivierte Wissenseinträge werden nicht exportiert.')
      const data = transferableNoteData(note)
      const origin = this.originOf(state, note.id) ?? {
        installation: state.installation,
        project: input.projectStable,
      }
      items.push({
        kind: 'knowledge',
        id: note.id,
        version: note.version,
        updated: note.updated,
        revision: knowledgeRevision(data),
        origin,
        data,
      })
    }
    for (const id of input.skills) {
      const skill = skills.get(id)
      if (!skill) throw Error('Skill fehlt: ' + id)
      const data = normalizeSkillData(skill.data)
      const revision = skillRevision({ id, version: skill.version, data })
      if (revision !== skill.revision) throw Error('Austauschbestand enthält eine ungültige Prüfsumme.')
      const origin =
        skill.source === 'imported' && skill.origin
          ? skill.origin
          : { installation: state.installation, project: input.projectStable }
      items.push({
        kind: 'skill',
        id,
        version: skill.version,
        updated: skill.updated,
        revision,
        origin,
        data,
      })
    }
    items.sort((a, b) =>
      a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind.localeCompare(b.kind),
    )
    const pkg = exchangePackage.parse({
      format: exchangeFormat,
      version: exchangeVersion,
      exportedAt: Date.now(),
      project: input.projectStable,
      items,
    })
    const text = JSON.stringify(pkg, null, 2) + '\n'
    if (Buffer.byteLength(text) > exchangeMaxBytes)
      throw Error('Über 5 MiB. Bitte Auswahl eingrenzen.')
    return safeExport(text)
  }

  importPreview(text: string, target: ImportTarget): ExchangeImportPreview {
    const pkg = parseExchangeText(text)
    const state = this.store.load()
    const skills = this.mergedSkills(state)
    const indices = this.noteIndex()
    const byId = new Map(indices.map((note) => [note.id, note]))
    const byTitle = new Map<string, Index[]>()
    for (const note of indices) {
      const list = byTitle.get(note.title)
      if (list) list.push(note)
      else byTitle.set(note.title, [note])
    }
    const originProject = pkg.project
    const checked = target.projectContext
    const match = originProject === null ? true : checked && target.projectStable === originProject
    const blocked = originProject !== null && checked && target.projectStable !== originProject
    const project: ExchangeProjectCheck = {
      origin: originProject,
      target: target.projectStable,
      checked,
      match,
      blocked,
    }
    const counts = { new: 0, duplicate: 0, conflict: 0 }
    const items: ExchangePreviewItem[] = []
    for (const item of pkg.items) {
      let preview: ExchangePreviewItem
      if (item.kind === 'knowledge') {
        let local: ExchangeLocalKnowledge | null = null
        let duplicate: 'id' | 'content' | null = null
        let status: ExchangePreviewItem['status'] = 'new'
        const own = byId.get(item.id)
        const loadLocal = (index: Index): ExchangeLocalKnowledge => {
          const note = this.memory.read(index.id)
          const data = transferableNoteData(note)
          return {
            id: note.id,
            version: note.version,
            updated: note.updated,
            revision: knowledgeRevision(data),
            origin: this.originOf(state, note.id),
            source: 'note',
            data,
          }
        }
        if (own) {
          local = loadLocal(own)
          if (local.revision === item.revision) {
            status = 'duplicate'
            duplicate = 'id'
          } else status = 'conflict'
        } else {
          for (const candidate of byTitle.get(item.data.title) ?? []) {
            const found = loadLocal(candidate)
            if (found.revision === item.revision) {
              local = found
              status = 'duplicate'
              duplicate = 'content'
              break
            }
          }
        }
        preview = {
          kind: 'knowledge',
          id: item.id,
          version: item.version,
          updated: item.updated,
          revision: item.revision,
          origin: item.origin,
          data: item.data,
          status,
          duplicate,
          local,
        }
      } else {
        const current = skills.get(item.id)
        let local: ExchangeLocalSkill | null = null
        let status: ExchangePreviewItem['status'] = 'new'
        let duplicate: 'id' | null = null
        if (current) {
          local = {
            id: current.id,
            version: current.version,
            updated: current.updated,
            revision: current.revision,
            origin: current.origin,
            source: current.source,
            data: current.data,
          }
          if (current.revision === item.revision) {
            status = 'duplicate'
            duplicate = 'id'
          } else status = 'conflict'
        }
        preview = {
          kind: 'skill',
          id: item.id,
          version: item.version,
          updated: item.updated,
          revision: item.revision,
          origin: item.origin,
          data: item.data,
          status,
          duplicate,
          local,
        }
      }
      counts[preview.status]++
      items.push(preview)
    }
    const reference = randomUUID()
    this.remember(reference, {
      items,
      fingerprint: this.fingerprint(),
      target: { projectStable: target.projectStable, projectContext: target.projectContext },
      blocked,
    })
    return { reference, exportedAt: pkg.exportedAt, project, counts, items }
  }

  importApply(input: {
    reference: string
    decisions: ExchangeDecision[]
    target: ImportTarget
  }): ExchangeImportResult {
    const pending = this.pending.get(input.reference)
    if (!pending) throw Error('Vorschau abgelaufen oder ungültig. Import erneut prüfen.')
    if (
      pending.target.projectContext !== input.target.projectContext ||
      pending.target.projectStable !== input.target.projectStable
    ) {
      this.pending.delete(input.reference)
      throw Error('Projektstand hat sich geändert. Vorschau erneuern.')
    }
    if (pending.blocked) {
      this.pending.delete(input.reference)
      throw Error(
        'Paket gehört zu einem anderen Projekt. Zuerst passendes Projektmanifest übernehmen oder ohne Projektbezug importieren.',
      )
    }
    if (this.fingerprint() !== pending.fingerprint) {
      this.pending.delete(input.reference)
      throw Error('Bestand seit der Vorschau geändert. Vorschau erneuern.')
    }
    const decisionMap = new Map<string, ExchangeDecision>()
    for (const decision of input.decisions) {
      const key = decision.kind + ':' + decision.id
      if (decisionMap.has(key)) throw Error('Doppelte Entscheidung.')
      decisionMap.set(key, decision)
    }
    const actions: { item: ExchangePreviewItem; action: 'import' | 'take' }[] = []
    for (const decision of input.decisions) {
      const item = pending.items.find(
        (candidate) => candidate.kind === decision.kind && candidate.id === decision.id,
      )
      if (!item) throw Error('Unbekannter Eintrag in der Entscheidung.')
      if (item.revision !== decision.revision)
        throw Error('Entscheidung passt nicht zur Vorschau. Import erneut prüfen.')
      if (item.status === 'duplicate') throw Error('Duplikat wird übersprungen.')
      if (item.status === 'new') {
        if (decision.action !== 'import') throw Error('Neue Einträge nur mit Aktion import übernehmen.')
        actions.push({ item, action: 'import' })
      } else if (decision.action === 'take') actions.push({ item, action: 'take' })
      else if (decision.action !== 'keep')
        throw Error('Konflikt: lokale oder importierte Fassung wählen.')
    }
    const duplicates = pending.items.filter((item) => item.status === 'duplicate').length
    const conflicts = pending.items.filter((item) => item.status === 'conflict').length
    const taken = actions.filter(({ action }) => action === 'take').length
    const kept = conflicts - taken
    if (!actions.length) {
      this.pending.delete(input.reference)
      return {
        knowledgeImported: 0,
        knowledgeUpdated: 0,
        skillsImported: 0,
        skillsUpdated: 0,
        kept,
        duplicates,
      }
    }
    const state = structuredClone(this.store.load())
    const now = Date.now()
    let knowledgeImported = 0
    let knowledgeUpdated = 0
    let skillsImported = 0
    let skillsUpdated = 0
    let changed = false
    // Alles prüfen, bevor der erste Eintrag geschrieben wird.
    for (const { item, action } of actions) {
      if (item.kind === 'knowledge') {
        if (action === 'take') {
          const local = item.local
          if (!local) throw Error('Lokale Fassung fehlt. Vorschau erneuern.')
          const current = this.memory.read(item.id)
          const data = transferableNoteData(current)
          if (current.version !== local.version || knowledgeRevision(data) !== local.revision)
            throw Error('Eintrag zwischenzeitlich geändert. Vorschau erneuern.')
        }
      } else if (action === 'import') {
        if (state.skills.length >= 500) throw Error('Zu viele Skills im Austauschbestand.')
      } else {
        const stored = state.skills.find((skill) => skill.id === item.id)
        if (
          stored &&
          !stored.versions.some((version) => version.revision === item.revision) &&
          stored.versions.length >= exchangeMaxVersions
        )
          throw Error('Zu viele Versionen für diesen Skill.')
      }
    }
    this.pending.delete(input.reference)
    for (const { item, action } of actions) {
      if (item.kind === 'knowledge') {
        const data = item.data
        const form: Entry = {
          title: data.title,
          body: data.body,
          summary: data.summary,
          source: data.source,
          tags: [...data.tags],
          scope: data.scope,
          owner: '',
          grants: [],
          visible: false,
          links: [],
          archived: false,
        }
        if (action === 'import') {
          this.memory.importExchange(item.id, form)
          const existing = state.origins.find((entry) => entry.id === item.id)
          if (existing) existing.origin = item.origin
          else state.origins.push({ id: item.id, origin: item.origin })
          knowledgeImported++
        } else {
          const local = item.local!
          this.memory.edit({ type: 'save', base: { id: item.id, version: local.version }, form })
          knowledgeUpdated++
        }
        changed = true
      } else if (item.kind === 'skill') {
        const version: StoredSkillVersion = {
          version: item.version,
          revision: item.revision,
          updated: item.updated,
          origin: item.origin,
          importedAt: now,
          data: item.data,
        }
        if (action === 'import') {
          state.skills.push({ id: item.id, current: item.revision, versions: [version] })
          skillsImported++
        } else {
          let stored = state.skills.find((skill) => skill.id === item.id)
          if (!stored) {
            const local = item.local!
            const localRecord: StoredSkillVersion = {
              version: local.version,
              revision: local.revision,
              updated: local.updated,
              origin: local.origin ?? { installation: state.installation, project: null },
              importedAt: now,
              data: local.data,
            }
            stored = {
              id: item.id,
              current: item.revision,
              versions: [localRecord, version],
            }
            state.skills.push(stored)
          } else {
            if (!stored.versions.some((candidate) => candidate.revision === item.revision))
              stored.versions.push(version)
            stored.current = item.revision
          }
          skillsUpdated++
        }
        changed = true
      }
    }
    if (changed) this.store.save(state)
    return {
      knowledgeImported,
      knowledgeUpdated,
      skillsImported,
      skillsUpdated,
      kept,
      duplicates,
    }
  }
}
