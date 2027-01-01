import { it, expect, afterEach } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { History } from '../core/history'
import { fields, inScope, type Entry, type Note } from '../shared/memory'
import type { Agent, Cast } from '../shared/api'

// L09 · Wissen und Zugriffsrechte.
// Zwei Rollen (Positionen) mit je einem eigenen Wissensbereich. Alle Texte sind
// künstlich und tragen eindeutige Suchbegriffe, damit Treffer zählbar sind.
const TERM_A = 'Zahnradquarz'
const TERM_B = 'Mondfalter'
const TERM_Z = 'Quellstein'

let db: History
afterEach(() => db.close())

const policy = { online: 'allow', review: 'allow', contact: 'allow', context: 'allow' } as const

function save(extra: Partial<Entry> & { title: string; body: string }): Note {
  return db.memory.edit({ type: 'save', form: extra })!
}

function profile() {
  const path = join(mkdtempSync(join(tmpdir(), 'nexus-memory-access-')), 'db')
  db = new History(path)
  const planung = db.team.save({ type: 'position', name: 'Planung', unit: null, policy }) as string
  const architektur = db.team.save({
    type: 'position',
    name: 'Architektur',
    unit: null,
    policy,
  }) as string
  const alpha = db.team.save({
    type: 'agent',
    provider: 'codex',
    name: 'Alpha',
    position: planung,
    model: '',
    instructions: '',
  }) as string
  const beta = db.team.save({
    type: 'agent',
    provider: 'claude',
    name: 'Beta',
    position: architektur,
    model: '',
    instructions: '',
  }) as string
  const noteA = save({
    title: 'Prüfnotiz Alpha',
    body: `Bereich Alpha ${TERM_A} Größe`,
    tags: ['Quarz'],
    scope: 'Position',
    owner: planung,
    grants: [alpha],
    visible: true,
  })
  const noteB = save({
    title: 'Prüfnotiz Beta',
    body: `Bereich Beta ${TERM_B} Überblick`,
    tags: ['Falter'],
    scope: 'Position',
    owner: architektur,
    grants: [beta],
    visible: true,
  })
  return { path, planung, architektur, alpha, beta, noteA, noteB }
}

function agent(id: string): Agent {
  return db.team.list().agents.find((a) => a.id === id)!
}
function cast(id: string): Cast {
  const a = agent(id)
  return { [a.provider]: { ...a, role: a.name } } as Cast
}

it('trennt zwei Rollen und zwei Wissensbereiche beim Kontext', () => {
  const { planung, architektur, alpha, beta, noteA, noteB } = profile()
  const ref = (n: Note) => [{ id: n.id, version: n.version, summary: false }]
  // Zulässig: der eigene Bereich mit Freigabe für das eigene Profil.
  expect(db.memory.context(ref(noteA), cast(alpha), 'direct')).toHaveLength(1)
  expect(db.memory.context(ref(noteB), cast(beta), 'direct')).toHaveLength(1)
  // Gesperrt: fremdes Profil, fremder Bereich, falsche Zuordnung schon beim Speichern.
  expect(() => db.memory.context(ref(noteA), cast(beta), 'direct')).toThrow(/freigegeben/)
  expect(() => db.memory.context(ref(noteB), cast(alpha), 'direct')).toThrow(/freigegeben/)
  expect(() =>
    save({
      title: 'Falscher Bereich',
      body: 'x',
      scope: 'Position',
      owner: planung,
      grants: [beta],
    }),
  ).toThrow(/Bereich/)
  expect(() => save({ title: 'Ohne Zuordnung', body: 'x', scope: 'Position' })).toThrow(/Bereich/)
  expect(architektur).not.toBe(planung)
})

it('findet über die Suche je Bereich nur den eigenen künstlichen Begriff', () => {
  const { noteA, noteB } = profile()
  // Die Bibliothek gehört dem Benutzer. Sie zeigt beide Bereiche, die Trennung
  // greift erst beim Kontext (siehe Tests unten und die Lücke in der Übergabe).
  expect(db.memory.list({ query: TERM_A }).map((n) => n.id)).toEqual([noteA.id])
  expect(db.memory.list({ query: TERM_B }).map((n) => n.id)).toEqual([noteB.id])
  // Mehrere Wörter werden verknüpft, nicht geodert.
  expect(db.memory.list({ query: `${TERM_A} ${TERM_B}` })).toHaveLength(0)
  expect(db.memory.list()).toHaveLength(2)
  // Die Indexliste trägt keinen Inhalt, keine Kurzfassung und keine Quelle.
  expect(db.memory.list({ query: TERM_A })[0]).not.toHaveProperty('body')
  expect(db.memory.list({ query: TERM_A })[0]).not.toHaveProperty('summary')
})

it('zeigt Vorschau und Versionswechsel nur mit dem aktuellen Stand', () => {
  const { alpha, noteA } = profile()
  expect(db.memory.read(noteA.id).body).toContain(TERM_A)
  const second = db.memory.edit({
    type: 'save',
    base: { id: noteA.id, version: 1 },
    form: { ...fields(noteA), body: `Neue Fassung ${TERM_A}` },
  })!
  expect(second.version).toBe(2)
  // Versionsansicht: alte und neue Fassung bleiben lesbar, die alte veraltet nicht.
  expect(db.memory.read(noteA.id, 1).body).toContain('Bereich Alpha')
  expect(db.memory.read(noteA.id).body).toContain('Neue Fassung')
  expect(() =>
    db.memory.edit({
      type: 'save',
      base: { id: noteA.id, version: 1 },
      form: { ...fields(noteA), body: 'Veraltet' },
    }),
  ).toThrow(/Veraltete/)
  // Ein Kontextverweis auf die alte Fassung wird abgelehnt.
  expect(() =>
    db.memory.context([{ id: noteA.id, version: 1, summary: false }], cast(alpha), 'direct'),
  ).toThrow(/geändert/)
  // Alte Fassungen stehen nicht in der Suche: nur die aktuelle Version ist indiziert.
  expect(db.memory.list({ query: TERM_A })).toHaveLength(1)
  expect(db.memory.list({ query: 'Neue Fassung' })).toHaveLength(1)
})

it('verknüpft Bereiche nur über sichtbare Titel und löst Verweise beim Löschen', () => {
  const { noteA, noteB } = profile()
  // Nur sichtbare Einträge erscheinen als Knoten im Graphen.
  const link = save({
    title: 'Querverweis',
    body: 'Siehe Alpha',
    links: [noteA.id],
    visible: true,
  })
  expect(db.memory.read(link.id).links).toEqual([noteA.id])
  const graph = db.graph()
  expect(graph.links.some((l) => l.relation === 'Verweist auf')).toBe(true)
  expect(JSON.stringify(graph)).toContain('Prüfnotiz Alpha')
  expect(JSON.stringify(graph)).not.toContain(TERM_A)
  expect(JSON.stringify(graph)).not.toContain('Bereich Alpha')
  // Löschen bereinigt den Rückverweis und entfernt alle Fassungen aus dem Index.
  db.memory.edit({ type: 'delete', base: { id: noteA.id, version: 1 } })
  expect(db.memory.read(link.id).links).toEqual([])
  expect(db.memory.list({ query: TERM_A })).toHaveLength(0)
  expect(() => db.memory.read(noteA.id, 1)).toThrow(/nicht mehr verfügbar/)
  expect(
    db.inspect((d) =>
      d.prepare('SELECT count(*) AS c FROM revisions WHERE id=?').get(noteA.id),
    ),
  ).toEqual({ c: 0 })
  expect(db.memory.read(noteB.id).body).toContain(TERM_B)
})

it('entzieht einen gewährten Zugriff für Kontext, Auswahl, alte Fassung und Neustart', () => {
  const { path, alpha, noteA } = profile()
  const ref = (version = 1) => [{ id: noteA.id, version, summary: false }]
  // Vorher: freigegeben und auswählbar.
  expect(db.memory.context(ref(), cast(alpha), 'direct')).toHaveLength(1)
  const pickable = () =>
    db.memory
      .list({})
      .filter((n) => n.grants.includes(alpha) && inScope(n, agent(alpha), db.team.list()))
      .map((n) => n.id)
  expect(pickable()).toContain(noteA.id)
  // Entzug der Freigabe.
  const revoked = db.memory.edit({
    type: 'save',
    base: { id: noteA.id, version: 1 },
    form: { ...fields(noteA), grants: [] },
  })!
  expect(revoked.version).toBe(2)
  expect(revoked.grants).toEqual([])
  // Erneute Auswahl und erneuter Kontext: gesperrt.
  expect(pickable()).not.toContain(noteA.id)
  expect(() => db.memory.context(ref(2), cast(alpha), 'direct')).toThrow(/freigegeben/)
  // Ein Verweis auf die noch freigegebene alte Fassung bleibt gesperrt.
  expect(() => db.memory.context(ref(1), cast(alpha), 'direct')).toThrow(/geändert/)
  // Neustart: der Entzug bleibt bestehen, der Inhalt bleibt für den Besitzer da.
  db.close()
  db = new History(path)
  expect(() => db.memory.context(ref(2), cast(alpha), 'direct')).toThrow(/freigegeben/)
  expect(db.memory.read(noteA.id).body).toContain(TERM_A)
  expect(db.memory.list({ query: TERM_A })).toHaveLength(1)
})

it('behandelt Umlaute in zerlegter und zusammengesetzter Eingabe gleich', () => {
  const { noteA, noteB } = profile()
  const nfd = (s: string) => s.normalize('NFD')
  const nfc = (s: string) => s.normalize('NFC')
  // Suchbegriff mit Umlaut in beiden Schreibweisen.
  expect(nfd('Prüfnotiz')).not.toBe(nfc('Prüfnotiz'))
  expect(db.memory.list({ query: nfd('Prüfnotiz Alpha') }).map((n) => n.id)).toEqual([noteA.id])
  expect(db.memory.list({ query: nfc('Prüfnotiz Alpha') }).map((n) => n.id)).toEqual([noteA.id])
  expect(db.memory.list({ query: nfd('Überblick') }).map((n) => n.id)).toEqual([noteB.id])
  expect(db.memory.list({ query: nfd('Größe') }).map((n) => n.id)).toEqual([noteA.id])
  // Ein zerlegt gespeicherter Text ist mit zusammengesetzter Eingabe auffindbar.
  const decomposed = save({
    title: 'Zerlegte Probe',
    body: `U\u0308berblick ${nfd('Grüße')} ${TERM_Z}`,
    tags: [nfd('Prüfung')],
  })
  expect(decomposed.title).toBe('Zerlegte Probe')
  expect(db.memory.list({ query: nfc('Grüße') }).map((n) => n.id)).toEqual([decomposed.id])
  expect(db.memory.list({ query: nfd('Grüße') }).map((n) => n.id)).toEqual([decomposed.id])
  expect(db.memory.list({ query: nfc('Prüfung') }).map((n) => n.id)).toEqual([decomposed.id])
  // Akzente und Trema bleiben bei der Suche ohne Umlaut toleriert.
  expect(db.memory.list({ query: 'prufnotiz' }).map((n) => n.title).sort()).toEqual([
    'Prüfnotiz Alpha',
    'Prüfnotiz Beta',
  ])
  // Nur Trema ohne Buchstabe ergibt kein Suchwort und keinen Treffer.
  expect(db.memory.list({ query: '\u0308' })).toHaveLength(3)
  expect(db.memory.list({ query: '" OR *' })).toHaveLength(0)
})

it('filtert nach Tags nur über die Volltextsuche und lehnt eigene Filter ab', () => {
  const { noteA } = profile()
  expect(db.memory.list({ query: 'Quarz' }).map((n) => n.id)).toEqual([noteA.id])
  expect(db.memory.list({ query: '#Quarz' }).map((n) => n.id)).toEqual([noteA.id])
  expect(db.memory.list({ query: 'quarz' }).map((n) => n.id)).toEqual([noteA.id])
  expect(db.memory.list({ query: 'Falter' }).map((n) => n.title)).toEqual(['Prüfnotiz Beta'])
  // Einen eigenen Tag- oder Bereichsfilter gibt es im Vertrag nicht. Der
  // Bereichsfilter der Oberfläche arbeitet nur auf den geladenen Zeilen.
  expect(() => db.memory.list({ tag: 'Quarz' })).toThrow()
  expect(() => db.memory.list({ scope: 'Position' })).toThrow()
  expect(() => db.memory.list({ query: 'x'.repeat(201) })).toThrow()
  expect(() => db.memory.list({ query: 7 })).toThrow()
})

it('löscht einen Eintrag mit allen Fassungen und nimmt ihn aus der Suche', () => {
  const { noteA } = profile()
  const second = db.memory.edit({
    type: 'save',
    base: { id: noteA.id, version: 1 },
    form: { ...fields(noteA), body: `Zweite Fassung ${TERM_A}` },
  })!
  expect(second.version).toBe(2)
  expect(db.memory.list({ query: TERM_A })).toHaveLength(1)
  db.memory.edit({ type: 'delete', base: { id: noteA.id, version: 2 } })
  expect(db.memory.list({ query: TERM_A })).toHaveLength(0)
  expect(db.memory.list()).toHaveLength(1)
  expect(() => db.memory.read(noteA.id, 1)).toThrow(/nicht mehr verfügbar/)
  expect(() => db.memory.read(noteA.id, 2)).toThrow(/nicht mehr verfügbar/)
})

// Die folgenden Prüfungen halten Lücken der zentralen Rechteprüfung fest. Sie
// schlagen heute fehl und zeigen damit die Abnahme von L09 an. Sobald Claude 1
// die Prüfung ergänzt, meldet Vitest sie als unerwartet bestanden und die
// Erwartung wird auf den neuen Stand umgestellt. Siehe Übergabe MAC02.

it.fails('Lücke L09: Suche liefert den Eintrag nach Entzug weiter', () => {
  const { alpha, noteA } = profile()
  db.memory.edit({
    type: 'save',
    base: { id: noteA.id, version: 1 },
    form: { ...fields(noteA), grants: [] },
  })
  // list() kennt kein anfragendes Profil. Titel, Tags, Bereich und Freigaben
  // bleiben auch nach dem Entzug über notes({query}) abrufbar.
  expect(db.memory.list({ query: TERM_A })).toHaveLength(0)
  expect(agent(alpha)).toBeDefined()
})

it.fails('Lücke L09: Vorschau zeigt ältere Fassung mit alten Freigaben', () => {
  const { alpha, noteA } = profile()
  db.memory.edit({
    type: 'save',
    base: { id: noteA.id, version: 1 },
    form: { ...fields(noteA), grants: [] },
  })
  // read(id, 1) liefert den alten Inhalt samt der inzwischen entzogenen Freigabe.
  expect(db.memory.read(noteA.id, 1).grants).toEqual([])
  expect(agent(alpha)).toBeDefined()
})

it.fails('Lücke L09: Graph zeigt den Titel nach Entzug der Freigabe', () => {
  const { noteA } = profile()
  db.memory.edit({
    type: 'save',
    base: { id: noteA.id, version: 1 },
    form: { ...fields(noteA), grants: [] },
  })
  // Sichtbarkeit im Graphen hängt nur an visible, nicht an den Freigaben.
  expect(JSON.stringify(db.graph())).not.toContain('Prüfnotiz Alpha')
})

it.fails('Lücke L09: Export kennt keine Rollen- oder Freigabeprüfung', () => {
  const { noteA } = profile()
  db.memory.edit({
    type: 'save',
    base: { id: noteA.id, version: 1 },
    form: { ...fields(noteA), grants: [] },
  })
  // exportFile() exportiert jeden angeforderten Eintrag ohne Profilbezug.
  expect(() =>
    db.memory.exportFile([{ id: noteA.id, version: 2 }]),
  ).toThrow()
})
