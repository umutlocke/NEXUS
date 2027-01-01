import { afterEach, describe, expect, it } from 'vitest'
import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SkillLibrary, exchangeSkillRevision } from '../core/skill-library'
import { catalog } from '../core/skills'
import {
  buildSkillText,
  diffLines,
  matchSkills,
  parseSkillText,
  selectSkills,
  skillData,
  skillMaxPackageBytes,
  type SkillData,
} from '../shared/skills'
import { skillStateFile } from '../shared/skill-editor'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})
function setup() {
  const profile = mkdtempSync(join(tmpdir(), 'nexus-skills-'))
  roots.push(profile)
  const bundled = mkdtempSync(join(tmpdir(), 'nexus-bundled-'))
  roots.push(bundled)
  return { profile, bundled, library: new SkillLibrary(profile, bundled) }
}
function writeBundled(root: string, id = 'review') {
  const source = join(process.cwd(), 'skills', id, 'SKILL.md')
  mkdirSync(join(root, id), { recursive: true })
  writeFileSync(join(root, id, 'SKILL.md'), readFileSync(source))
}
function draft(extra: Partial<SkillData> = {}): SkillData {
  return {
    id: 'mein-skill',
    name: 'Mein Skill',
    description: 'Kurze Beschreibung für Tests',
    version: '1.0.0',
    keywords: ['prüfung', 'test'],
    category: 'Prüfung',
    purpose: 'Ein harmloser Beispielzweck.',
    body: 'Prüfe den Text ruhig.\n\n- Schritt eins\n- Schritt zwei',
    ...extra,
  }
}

describe('Skill-Bibliothek und Beispiele', () => {
  it('liefert alle Beispiel-Skills mit Kategorie, Herkunft und Version', () => {
    const profile = mkdtempSync(join(tmpdir(), 'nexus-skills-'))
    roots.push(profile)
    const library = new SkillLibrary(profile, join(process.cwd(), 'skills'))
    const view = library.inventory()
    const ids = view.skills.map((skill) => skill.id)
    for (const id of [
      'math',
      'review',
      'summary',
      'code-review',
      'projektdokumentation',
      'fehleranalyse',
      'projektplanung',
      'qualitaetskontrolle',
      'uebersetzung',
    ])
      expect(ids).toContain(id)
    for (const skill of view.skills) {
      expect(skill.origin).toBe('bundled')
      expect(skill.status).toBe('active')
      expect(skill.version).toBe('1.0.0')
      expect(skill.category).toBeTruthy()
      expect(skill.description.length).toBeGreaterThan(0)
      expect(skill.purpose?.length ?? 0).toBeGreaterThan(0)
    }
    expect(new Set(view.skills.map((skill) => skill.category)).size).toBeGreaterThanOrEqual(6)
    expect(view.rejected).toEqual([])
    expect(catalog('skills').skills).toHaveLength(9)
    expect(catalog('skills').rejected).toEqual([])
  })

  it('legt eigene Skills getrennt vom Programmordner an und liest sie im Laufzeitkatalog', () => {
    const { profile, bundled, library } = setup()
    writeBundled(bundled)
    const before = readFileSync(join(bundled, 'review', 'SKILL.md'))
    const created = library.save({ mode: 'create', id: 'mein-skill', draft: draft() })
    expect(created.origin).toBe('own')
    expect(created.status).toBe('active')
    expect(created.revision).toMatch(/^[a-f0-9]{64}$/)
    expect(created.purpose).toBe('Ein harmloser Beispielzweck.')
    const file = join(profile, 'skills', 'mein-skill', 'SKILL.md')
    expect(existsSync(file)).toBe(true)
    const parsed = parseSkillText(readFileSync(file, 'utf8'))
    expect(parsed.meta.id).toBe('mein-skill')
    expect(parsed.body).toContain('Schritt eins')
    expect(readFileSync(join(bundled, 'review', 'SKILL.md')).equals(before)).toBe(true)
    expect(library.runtime().skills.map((skill) => skill.id)).toEqual(['mein-skill', 'review'])
    // Windows has no such mode. The profile folder is protected by the user account there.
    if (process.platform !== 'win32')
      expect(lstatSync(join(profile, 'skills', 'mein-skill', 'SKILL.md')).mode & 0o777).toBe(0o600)
    expect(() => library.save({ mode: 'create', id: 'mein-skill', draft: draft() })).toThrow(
      /bereits vergeben/,
    )
    expect(() =>
      library.save({ mode: 'create', id: 'review', draft: draft({ id: 'review' }) }),
    ).toThrow(/bereits vergeben/)
  })

  it('weist ungültige, doppelte und übergroße Eingaben ab', () => {
    const { library } = setup()
    expect(() =>
      library.save({ mode: 'create', id: 'mein-skill', draft: draft({ name: 'a\u202eb' }) }),
    ).toThrow()
    expect(() =>
      library.save({ mode: 'create', id: 'mein-skill', draft: draft({ version: 'v1' }) }),
    ).toThrow()
    expect(() =>
      library.save({ mode: 'create', id: 'mein-skill', draft: draft({ body: 'x'.repeat(4001) }) }),
    ).toThrow()
    expect(() =>
      library.save({ mode: 'create', id: 'mein-skill', draft: draft({ body: 'ä'.repeat(4000) }) }),
    ).toThrow(/zu groß/)
    expect(() =>
      library.save({ mode: 'create', id: 'mein-skill', draft: draft({ body: 'Text\u0000rest' }) }),
    ).toThrow()
    expect(() =>
      library.save({
        mode: 'create',
        id: 'mein-skill',
        draft: { ...draft(), unbekannt: 'wert' } as unknown as SkillData,
      }),
    ).toThrow()
    expect(() =>
      library.save({
        mode: 'create',
        id: 'mein-skill',
        draft: draft({ scope: 'project' }),
      }),
    ).toThrow(/Projektkennung/)
    expect(() =>
      library.save({
        mode: 'create',
        id: 'mein-skill',
        draft: draft({ project: 'projekt-a' }),
      }),
    ).toThrow()
    expect(library.inventory().skills).toEqual([])
  })
})

describe('Bearbeiten, Versionen, Deaktivieren und Archiv', () => {
  it('verlangt Version und unveränderte Fassung und stellt frühere Versionen wieder her', () => {
    const { library } = setup()
    const first = library.save({ mode: 'create', id: 'mein-skill', draft: draft() })
    const stale = first.revision
    expect(() =>
      library.save({
        mode: 'update',
        id: 'mein-skill',
        expectedRevision: 'a'.repeat(64),
        draft: draft({ version: '1.0.1' }),
      }),
    ).toThrow(/zwischenzeitlich/)
    expect(() =>
      library.save({
        mode: 'update',
        id: 'mein-skill',
        expectedRevision: stale,
        draft: draft({ version: '1.0.0' }),
      }),
    ).toThrow(/Version/)
    expect(() =>
      library.save({
        mode: 'update',
        id: 'mein-skill',
        expectedRevision: stale,
        draft: draft({ version: '0.9.9' }),
      }),
    ).toThrow(/höher/)
    const second = library.save({
      mode: 'update',
      id: 'mein-skill',
      expectedRevision: stale,
      draft: draft({ version: '1.1.0', body: 'Neue Anleitung mit mehr Inhalt.' }),
    })
    expect(second.version).toBe('1.1.0')
    const history = library.history('mein-skill')
    expect(history).toHaveLength(1)
    expect(history[0].version).toBe('1.0.0')
    expect(history[0].reason).toBe('save')
    expect(history[0].revision).toBe(first.revision)
    expect(() =>
      library.restore({
        id: 'mein-skill',
        revision: history[0].revision,
        expectedRevision: 'b'.repeat(64),
      }),
    ).toThrow(/zwischenzeitlich/)
    const restored = library.restore({
      id: 'mein-skill',
      revision: history[0].revision,
      expectedRevision: second.revision,
    })
    expect(restored.version).toBe('1.0.0')
    expect(restored.body).toContain('Schritt eins')
    expect(library.history('mein-skill').some((entry) => entry.version === '1.1.0')).toBe(true)
    expect(() =>
      library.restore({
        id: 'mein-skill',
        revision: restored.revision,
        expectedRevision: restored.revision,
      }),
    ).toThrow(/bereits aktiv/)
  })

  it('deaktiviert eigene und mitgelieferte Skills, ohne Paketdateien zu ändern', () => {
    const { library, bundled } = setup()
    writeBundled(bundled)
    const before = readFileSync(join(bundled, 'review', 'SKILL.md'))
    library.save({ mode: 'create', id: 'mein-skill', draft: draft() })
    const own = library.read('mein-skill')
    const off = library.status({ id: 'mein-skill', action: 'disable', expectedRevision: own.revision })
    expect(off.status).toBe('disabled')
    expect(library.runtime().skills.map((skill) => skill.id)).toEqual(['review'])
    expect(library.inventory().skills.some((skill) => skill.id === 'mein-skill')).toBe(true)
    const on = library.status({ id: 'mein-skill', action: 'enable', expectedRevision: off.revision })
    expect(on.status).toBe('active')
    const bundledReview = library.read('review')
    const blocked = library.status({
      id: 'review',
      action: 'disable',
      expectedRevision: bundledReview.revision,
    })
    expect(blocked.status).toBe('disabled')
    expect(library.runtime().skills.map((skill) => skill.id)).toEqual(['mein-skill'])
    expect(readFileSync(join(bundled, 'review', 'SKILL.md')).equals(before)).toBe(true)
    library.status({ id: 'review', action: 'enable', expectedRevision: blocked.revision })
    expect(library.runtime().skills.map((skill) => skill.id)).toEqual(['mein-skill', 'review'])
    expect(() =>
      library.status({ id: 'review', action: 'archive', expectedRevision: bundledReview.revision }),
    ).toThrow(/Mitgelieferte/)
  })

  it('archiviert eigene Skills und holt sie deaktiviert zurück', () => {
    const { library, profile } = setup()
    library.save({ mode: 'create', id: 'mein-skill', draft: draft() })
    const own = library.read('mein-skill')
    const archived = library.status({
      id: 'mein-skill',
      action: 'archive',
      expectedRevision: own.revision,
    })
    expect(archived.status).toBe('archived')
    expect(existsSync(join(profile, 'skills', 'mein-skill'))).toBe(false)
    expect(existsSync(join(profile, 'skill-archive', 'mein-skill', 'SKILL.md'))).toBe(true)
    expect(library.runtime().skills).toEqual([])
    expect(() =>
      library.save({
        mode: 'update',
        id: 'mein-skill',
        expectedRevision: archived.revision,
        draft: draft({ version: '1.0.1' }),
      }),
    ).toThrow(/wiederherstellen/)
    const restored = library.status({
      id: 'mein-skill',
      action: 'restore',
      expectedRevision: archived.revision,
    })
    expect(restored.status).toBe('disabled')
    expect(library.runtime().skills).toEqual([])
    const enabled = library.status({
      id: 'mein-skill',
      action: 'enable',
      expectedRevision: restored.revision,
    })
    expect(enabled.status).toBe('active')
    expect(library.runtime().skills.map((skill) => skill.id)).toEqual(['mein-skill'])
  })

  it('dupliziert Skills als eigenen Eintrag und lässt die Vorlage unberührt', () => {
    const { library, bundled } = setup()
    writeBundled(bundled)
    const before = readFileSync(join(bundled, 'review', 'SKILL.md'))
    const copy = library.duplicate({ id: 'review', newId: 'review-kopie' })
    expect(copy.origin).toBe('own')
    expect(copy.status).toBe('active')
    expect(copy.version).toBe('1.0.0')
    expect(copy.name).toContain('(Kopie)')
    expect(copy.body).toBe(library.read('review').body)
    expect(readFileSync(join(bundled, 'review', 'SKILL.md')).equals(before)).toBe(true)
    expect(() => library.duplicate({ id: 'review', newId: 'review-kopie' })).toThrow(/vergeben/)
    expect(() => library.duplicate({ id: 'review', newId: 'review' })).toThrow()
    expect(() => library.read('fehlt')).toThrow(/Skill fehlt/)
  })
})

describe('Modellübergreifende Nutzung und K11-Schnittstelle', () => {
  it('filtert nach Anbieter, Rechten und Projekt und liefert feste Fassungen', () => {
    const { library } = setup()
    library.save({
      mode: 'create',
      id: 'lokal-pruefen',
      draft: draft({
        id: 'lokal-pruefen',
        compatibility: { providers: ['ollama', 'studio'], rights: ['filesRead', 'review'] },
      }),
    })
    library.save({
      mode: 'create',
      id: 'projekt-a',
      draft: draft({
        id: 'projekt-a',
        scope: 'project',
        project: 'projekt-a',
        keywords: ['prüfung'],
      }),
    })
    const runtime = library.runtime().skills
    const all = matchSkills(runtime, { line: 'Prüfung vorbereiten' })
    expect(all.map((match) => match.id)).toEqual(['lokal-pruefen'])
    const codex = matchSkills(runtime, { line: 'Prüfung', provider: 'codex' })
    expect(codex.map((match) => match.id)).toEqual([])
    const noRights = matchSkills(runtime, {
      line: 'Prüfung',
      provider: 'ollama',
      allowedRights: ['filesRead'],
      project: 'projekt-a',
    })
    expect(noRights.map((match) => match.id)).toEqual(['projekt-a'])
    const allowed = matchSkills(runtime, {
      line: 'Prüfung',
      provider: 'ollama',
      allowedRights: ['filesRead', 'review'],
      project: 'projekt-a',
    })
    expect(allowed.map((match) => match.id)).toEqual(['lokal-pruefen', 'projekt-a'])
    expect(allowed[1].reasons).toContain('Projekt projekt-a')
    expect(allowed[1].revision).toMatch(/^[a-f0-9]{64}$/)
    const withoutProject = matchSkills(runtime, {
      line: 'Prüfung',
      provider: 'ollama',
      allowedRights: ['filesRead', 'review'],
    })
    expect(withoutProject.map((match) => match.id)).toEqual(['lokal-pruefen'])
    const explicit = selectSkills(
      ['projekt-a'],
      true,
      'Prüfung',
      runtime,
      { provider: 'ollama', allowedRights: ['filesRead', 'review'] },
    )
    expect(explicit.map((skill) => skill.id)).toEqual(['lokal-pruefen', 'projekt-a'])
    expect(selectSkills([], false, 'Prüfung', runtime)).toEqual([])
    expect(diffLines('a\nb', 'a\nc')).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'del', text: 'b' },
      { kind: 'add', text: 'c' },
    ])
  })
})

describe('Import, Export und Sicherheit', () => {
  it('exportiert einzelne Skills mit Kopfzeile und Pakete im J11-Format', () => {
    const { library } = setup()
    const own = library.save({ mode: 'create', id: 'mein-skill', draft: draft() })
    const single = library.exportText({ ids: ['mein-skill'], format: 'skill' })
    expect(single.filename).toBe('mein-skill.SKILL.md')
    expect(single.text).toContain('"id":"mein-skill"')
    expect(single.text).toContain('"category":"Prüfung"')
    expect(parseSkillText(single.text).meta.purpose).toBe('Ein harmloser Beispielzweck.')
    const pack = library.exportText({ ids: ['mein-skill'], format: 'package' })
    expect(pack.filename).toBe('nexus-exchange.json')
    const parsed = JSON.parse(pack.text)
    expect(parsed.format).toBe('nexus-exchange')
    expect(parsed.version).toBe(1)
    expect(parsed.project).toBeNull()
    expect(parsed.items).toHaveLength(1)
    expect(parsed.items[0]).toMatchObject({ kind: 'skill', id: 'mein-skill', version: '1.0.0' })
    const expected = exchangeSkillRevision('mein-skill', '1.0.0', {
      name: own.name,
      description: own.description,
      keywords: own.keywords,
      body: own.body,
    })
    expect(parsed.items[0].revision).toBe(expected)
    expect(parsed.items[0].data).not.toHaveProperty('category')
    expect(() => library.exportText({ ids: ['fehlt'], format: 'package' })).toThrow(/Skill fehlt/)
  })

  it('weist Zugangsschlüssel beim Export und Import ab', () => {
    const { library } = setup()
    const secret = 'Prüfe mit sk-' + 'A'.repeat(24) + '1234'
    library.save({ mode: 'create', id: 'geheim', draft: draft({ id: 'geheim', body: secret }) })
    expect(() => library.exportText({ ids: ['geheim'], format: 'skill' })).toThrow(
      /Zugangsschlüssel/,
    )
    expect(() => library.exportText({ ids: ['geheim'], format: 'package' })).toThrow(
      /Zugangsschlüssel/,
    )
    const file = buildSkillText(draft({ id: 'neu', body: secret }))
    expect(() => library.importPreview({ text: file })).toThrow(/Zugangsschlüssel/)
  })

  it('zeigt Import als Vorschau und legt Neues deaktiviert an', () => {
    const { library } = setup()
    const text = buildSkillText(draft({ id: 'importiert' }))
    const preview = library.importPreview({ text })
    expect(preview.format).toBe('skill')
    expect(preview.counts).toEqual({ new: 1, duplicate: 0, conflict: 0 })
    expect(preview.items[0].status).toBe('new')
    expect(preview.items[0].skill.id).toBe('importiert')
    expect(preview.notes.join(' ')).toMatch(/deaktiviert/)
    expect(library.inventory().skills).toEqual([])
    const result = library.importApply({
      reference: preview.reference,
      decisions: [{ id: 'importiert', revision: preview.items[0].revision, action: 'import' }],
    })
    expect(result).toEqual({ imported: 1, updated: 0, kept: 0, duplicates: 0 })
    const imported = library.read('importiert')
    expect(imported.status).toBe('disabled')
    expect(imported.origin).toBe('own')
    expect(library.runtime().skills).toEqual([])
    expect(() => library.importApply({ reference: preview.reference, decisions: [] })).toThrow(
      /Vorschau/,
    )
    const again = library.importPreview({ text })
    expect(again.items[0].status).toBe('duplicate')
    expect(again.items[0].local?.status).toBe('disabled')
    library.status({
      id: 'importiert',
      action: 'enable',
      expectedRevision: imported.revision,
    })
    expect(library.runtime().skills.map((skill) => skill.id)).toEqual(['importiert'])
  })

  it('lädt J11-Pakete mit Konflikt, Duplikat und Prüfsumme', () => {
    const { library } = setup()
    const local = library.save({ mode: 'create', id: 'mein-skill', draft: draft() })
    const bSource = bundleJ11([
      draft({ id: 'neu', name: 'Neu' }),
      draft({ id: 'mein-skill', version: '1.1.0', body: 'Importierte Fassung.' }),
      draft({ id: 'mein-skill', version: '1.0.0' }),
    ])
    expect(() => library.importPreview({ text: bSource })).toThrow(/Doppelte|Ungültiges/)
    const pack = bundleJ11([
      draft({ id: 'neu', name: 'Neu' }),
      draft({ id: 'mein-skill', version: '1.1.0', body: 'Importierte Fassung.' }),
    ])
    const preview = library.importPreview({ text: pack })
    expect(preview.format).toBe('nexus-exchange')
    expect(preview.counts).toEqual({ new: 1, duplicate: 0, conflict: 1 })
    const conflict = preview.items.find((item) => item.id === 'mein-skill')!
    expect(conflict.status).toBe('conflict')
    expect(conflict.replaceable).toBe(true)
    expect(conflict.local?.revision).not.toBe(conflict.revision)
    expect(conflict.local?.body).toBe(local.body)
    const result = library.importApply({
      reference: preview.reference,
      decisions: [
        { id: 'neu', revision: preview.items.find((item) => item.id === 'neu')!.revision, action: 'import' },
        { id: 'mein-skill', revision: conflict.revision, action: 'take' },
      ],
    })
    expect(result).toEqual({ imported: 1, updated: 1, kept: 0, duplicates: 0 })
    const taken = library.read('mein-skill')
    expect(taken.status).toBe('disabled')
    expect(taken.version).toBe('1.1.0')
    expect(taken.body).toBe('Importierte Fassung.')
    expect(library.history('mein-skill').some((entry) => entry.reason === 'import')).toBe(true)
    expect(library.runtime().skills).toEqual([])
  })

  it('weist veraltete Vorschauen, fremde Projektpakete und zu große Pakete ab', () => {
    const { library } = setup()
    const pack = bundleJ11([draft({ id: 'neu', name: 'Neu' })])
    const preview = library.importPreview({ text: pack })
    library.save({ mode: 'create', id: 'dazwischen', draft: draft({ id: 'dazwischen' }) })
    expect(() =>
      library.importApply({
        reference: preview.reference,
        decisions: [{ id: 'neu', revision: preview.items[0].revision, action: 'import' }],
      }),
    ).toThrow(/geändert/)
    const object = JSON.parse(pack)
    const projectBound = JSON.stringify({ ...object, project: '11111111-1111-4111-8111-111111111111' })
    expect(() => library.importPreview({ text: projectBound })).toThrow(/Projektgebundenes/)
    const badRevision = JSON.parse(pack)
    badRevision.items[0].revision = 'b'.repeat(64)
    expect(() => library.importPreview({ text: JSON.stringify(badRevision) })).toThrow(/Prüfsumme/)
    const unknown = JSON.parse(pack)
    unknown.items[0].rechte = ['alles']
    expect(() => library.importPreview({ text: JSON.stringify(unknown) })).toThrow(/Ungültiges Paket/)
    expect(() =>
      library.importPreview({ text: JSON.stringify({ format: 'nexus-exchange', version: 2 }) }),
    ).toThrow(/neueren NEXUS-Version/)
    expect(() =>
      library.importPreview({ text: ' '.repeat(skillMaxPackageBytes + 1) }),
    ).toThrow(/zu groß/)
  })

  it('verweigert Überschreiben mitgelieferter Skills und folgt keinen Verknüpfungen', () => {
    const { library, profile, bundled } = setup()
    writeBundled(bundled, 'review')
    const pack = bundleJ11([draft({ id: 'review', version: '2.0.0' })])
    const preview = library.importPreview({ text: pack })
    expect(preview.items[0].status).toBe('conflict')
    expect(preview.items[0].replaceable).toBe(false)
    expect(() =>
      library.importApply({
        reference: preview.reference,
        decisions: [{ id: 'review', revision: preview.items[0].revision, action: 'take' }],
      }),
    ).toThrow(/nicht überschrieben/)
    library.save({ mode: 'create', id: 'mein-skill', draft: draft() })
    const outside = mkdtempSync(join(tmpdir(), 'nexus-outside-'))
    roots.push(outside)
    writeFileSync(join(outside, 'SKILL.md'), buildSkillText(draft({ id: 'fremd' })))
    symlinkSync(outside, join(profile, 'skills', 'fremd'), 'junction')
    const view = library.inventory()
    expect(view.skills.some((skill) => skill.id === 'fremd')).toBe(false)
    expect(view.rejected).toContain('fremd')
    const statePath = join(profile, skillStateFile)
    chmodSync(statePath, 0o600)
    writeFileSync(statePath, JSON.stringify({ format: 'falsch', version: 1 }))
    expect(() => library.inventory()).toThrow(/ungültige Felder|beschädigt/)
  })
})

function bundleJ11(skills: SkillData[]) {
  return JSON.stringify({
    format: 'nexus-exchange',
    version: 1,
    exportedAt: Date.now(),
    project: null,
    items: skills.map((skill) => {
      const data = {
        name: skill.name,
        description: skill.description,
        keywords: skill.keywords,
        body: skill.body,
      }
      return {
        kind: 'skill',
        id: skill.id,
        version: skill.version,
        updated: Date.now(),
        revision: exchangeSkillRevision(skill.id, skill.version, data),
        origin: { installation: '11111111-1111-4111-8111-111111111111', project: null },
        data,
      }
    }),
  })
}

it('hält NEXUS mit beschädigtem Skill-Zustand bedienbar und bietet dann keine Skills an', () => {
  const { library, profile, bundled } = setup()
  writeBundled(bundled)
  expect(library.runtime().skills).toHaveLength(1)
  writeFileSync(join(profile, skillStateFile), '{')
  expect(library.runtime()).toEqual({ skills: [], rejected: ['Skill-Zustand ist beschädigt.'] })
  expect(readFileSync(join(profile, skillStateFile), 'utf8')).toBe('{')
})
it('liest einen außerhalb von NEXUS geänderten Skill neu und folgt keinem späteren Link', () => {
  const { library, profile } = setup()
  library.save({ mode: 'create', id: 'mein-skill', draft: draft() })
  const first = library.runtime().skills[0]
  expect(library.runtime().skills[0]).toEqual(first)
  const path = join(profile, 'skills', 'mein-skill', 'SKILL.md')
  writeFileSync(path, buildSkillText(draft({ body: 'Neuer Text von außen.' })))
  const changed = library.runtime().skills[0]
  expect(changed.body).toBe('Neuer Text von außen.')
  expect(changed.revision).not.toBe(first.revision)
  linkSync(path, join(profile, 'zweiter-name'))
  expect(library.runtime()).toEqual({ skills: [], rejected: ['mein-skill'] })
})
