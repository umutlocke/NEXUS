import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
// @ts-ignore local standalone Node program
import {
  analyse,
  collect,
  entries,
  meta,
  openGit,
  plain,
  verdict,
} from '../project-memory-data.mjs'
// @ts-ignore local standalone Node program
import { period, render, update, write } from '../project-memory.mjs'
// @ts-ignore local standalone Node program
import { remember } from '../vault-sync.mjs'

const list = (first: string) => `# Aufgaben

## Beta 8 · Git

| Kennung | Ziel | Umsetzung | Abnahme |
|---|---|---|---|
| J01 · ${first} · P0 | Lesen | Status lesen | Test |
| J02 · offen · P1 | Schreiben | Nach J01 umsetzen | Test |
| J03 · offen · P1 | Teilen | Nach J02 umsetzen | Test |
| J04 · offen · P1 | Prüfen · Mensch | Von Hand | Protokoll |
`
const coordination = `# Koordination

## Zuständigkeiten

| Agent | Branch | Kennung | Auftrag |
|---|---|---|---|
| Claude 2 | \`claude/j02-schreiben\` | J02 | Schreiben |

## Abhängigkeiten

| Kennung | Voraussetzung | Erfüllt | Wirkt auf |
|---|---|---|---|
| J01 | keine | ja | J02 |
`
const handover = (commit: string) => `# J02 · Schreiben

Branch: \`claude/j02-schreiben\` · Ausgangspunkt: main
Vorschlag für den Status: fertig
Bereit zur Integration: ja, Stand ${commit}

## Änderungen für den Nutzer

Schreiben geht.

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 1.1.2026 | J02a | Umgesetzt | \`${commit}\` |
| 1.1.2026 | J02b | Umgesetzt | \`abcdef1\` |

## Entscheidungen

| Anlass | Wahl | Begründung | Verworfen |
|---|---|---|---|
| Format | JSON statt YAML | Kein Paket nötig | YAML |

## Fehler und Lösungen

- **Datei gesperrt.** Zweiter Versuch hilft.

## Gemeinsame Änderungen

Schema 5

## Sicherheit

keine

## Tests

| Befehl | Plattform | Ergebnis |
|---|---|---|
| \`npm test\` | Windows | 9 von 10 bestanden |
| \`npm run build\` | Windows | bestanden |

## Offen

- macOS prüfen. Der Projektinhaber fragt.
- Entscheidung nötig: Soll YAML später folgen?

## Übergaben

keine
`

let dir: string, repo: string, code: string
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
function commit(subject: string, files: Record<string, string>) {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, name)), { recursive: true })
    writeFileSync(join(repo, name), text)
  }
  git('add', '.')
  git('commit', '-qm', subject)
  return git('rev-parse', '--short=7', 'HEAD')
}
const publish = (...names: string[]) =>
  names.forEach((n) => git('update-ref', 'refs/remotes/origin/' + n, n))
const vault = (name: string) => {
  const path = join(dir, name)
  mkdirSync(path)
  return path
}
const notes = (root: string) => join(root, 'Projektgedächtnis')
const state = (root: string) => join(notes(root), '.projektgedaechtnis.json')
const read = (root: string, name: string) => readFileSync(join(notes(root), name + '.md'), 'utf8')
const links = /\[\[Projektgedächtnis\/([^|#\]\\]+)(?:#\^([^|\]]+))?[|\\]/g
let known: ReturnType<typeof analyse>
const model = () => (known ??= analyse(collect(openGit('git', repo))))
const texts = (rows: { text: string }[]) => rows.map((r) => r.text).join('\n')

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'nexus-memory-test-'))
  repo = join(dir, 'source')
  mkdirSync(repo)
  git('init', '-qb', 'main')
  git('config', 'core.autocrlf', 'false')
  git('config', 'user.name', 'NEXUS Test')
  git('config', 'user.email', 'test@example.invalid')
  commit('Start', {
    'docs/ki-agenten/FREEBUFF.md': list('fertig'),
    'docs/ki-agenten/KOORDINATION.md': coordination,
    'core/schema.ts': 'export const schema = 4\n',
  })
  git('switch', '-qc', 'claude/j02-schreiben')
  code = commit('J02a · Schreiben', { 'core/schema.ts': 'export const schema = 5\n' })
  commit('J02 · Übergabe', {
    'docs/uebergaben/J02.md': handover(code),
    'docs/agentenverlauf/Claude-2/CHRONIK.md': '---\nagent: Claude 2\n---\n# Chronik\n\nA\n',
  })
  git('switch', '-qc', 'freebuff/j03-teilen', 'main')
  commit('J03 · Teilen', {
    'core/schema.ts': 'export const schema = 6\n',
    'docs/agentenverlauf/Claude-2/CHRONIK.md': '---\nagent: Claude 2\n---\n# Chronik\n\nB\n',
  })
  git('switch', '-qc', 'nur-lokal', 'main')
  commit('J04 · Unveröffentlicht', { 'docs/uebergaben/J04.md': '# J04 · Geheim\n' })
  publish('main', 'claude/j02-schreiben', 'freebuff/j03-teilen')
}, 30000)
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }))

describe('Auswertung', () => {
  it('nimmt den Status nur aus der Aufgabenliste und zeigt Meldungen daneben', () => {
    const m = model()
    const of = (id: string) => m.byId.get(id)
    expect(of('J01').group).toBe('fertig')
    expect(of('J02')).toMatchObject({ state: 'offen', group: 'integration' })
    expect(of('J03')).toMatchObject({ group: 'blockiert', needs: [{ id: 'J02', soon: 'branch' }] })
    expect(of('J04').group).toBe('mensch')
    expect(m.handovers.map((h: { id: string }) => h.id)).toEqual(['J02'])
    expect(m.handovers[0]).toMatchObject({ proposed: 'fertig', readiness: 'ja', readyAt: code })
  })
  it('meldet Lücken, Widersprüche und Konflikte, ohne zu entscheiden', () => {
    const m = model()
    expect(texts(m.gaps)).toContain(
      'Übergabe J02: fehlende oder leere Abschnitte: Fehlgeschlagene Wege',
    )
    expect(texts(m.gaps)).toContain('kein Commit auf GitHub sind: abcdef1')
    expect(texts(m.gaps)).toContain('Codex hat keinen Agentenverlauf')
    expect(texts(m.gaps)).toContain('freebuff/j03-teilen ändert Code, hat aber keine Übergabedatei')
    expect(texts(m.duplicates)).toContain('Claude-2 hat unabhängig geänderte Fassungen')
    expect(texts(m.conflicts)).toContain('claude/j02-schreiben (5), freebuff/j03-teilen (6)')
    expect(m.waiting).toMatchObject([{ text: 'Soll YAML später folgen?', sure: true }])
    expect(m.branches.every((b: { conflicts: string[] }) => b.conflicts.length === 0)).toBe(true)
  })
  it('erkennt Konflikte zwischen Branches, ohne Objekte im Repository anzulegen', () => {
    const count = () => git('count-objects', '-v')
    const before = count()
    const files = openGit('git', repo).conflicts('claude/j02-schreiben', 'freebuff/j03-teilen')
    expect(files.sort()).toEqual(['core/schema.ts', 'docs/agentenverlauf/Claude-2/CHRONIK.md'])
    expect(count()).toBe(before)
  })
  it('meldet mehrere offene Integrationsbranches, statt still einen zu wählen', () => {
    const names = ['integration/a', 'claude/integration-b']
    const tips = ['claude/j02-schreiben', 'freebuff/j03-teilen']
    names.forEach((n, i) => git('update-ref', 'refs/remotes/origin/' + n, tips[i]))
    try {
      const m = analyse(collect(openGit('git', repo)))
      expect(texts(m.conflicts)).toContain('Mehrere offene Integrationsbranches: ')
      expect(names).toContain(m.gathering.name)
    } finally {
      names.forEach((n) => git('update-ref', '-d', 'refs/remotes/origin/' + n))
    }
  })
  it('liest Tabellen, Überschriften und Listen', () => {
    const names = { title: 'Fehler', cause: 'Ursache', fix: 'Lösung' }
    expect(
      entries('| Fehler | Ursache | Lösung |\n|---|---|---|\n| A\\|B | C | D |', names),
    ).toMatchObject([{ title: 'A|B', cause: 'C', fix: 'D' }])
    expect(
      entries('## F1 · Hänger\n\n**Ursache:** Sperre\n\n**Lösung:** Warten\n', names),
    ).toMatchObject([{ title: 'F1 · Hänger', cause: 'Sperre', fix: 'Warten' }])
    expect(entries('- Erstens\n  weiter\n- Zweitens', names)).toMatchObject([
      { title: 'Erstens weiter' },
      { title: 'Zweitens' },
    ])
    expect(entries('keine', names)).toEqual([])
    expect(meta('---\nkennungen: [J01, "J02"]\nstatus: laufend\n---\nText').data).toEqual({
      kennungen: ['J01', 'J02'],
      status: 'laufend',
    })
  })
  it('entfernt private Angaben und wirksame Auszeichnung', () => {
    const text = plain(
      'Mail a.b@example.org in C:\\Users\\name\\x mit sk-' +
        'a'.repeat(24) +
        ' [[Eigene Notizen/Privat]] <script>',
    )
    expect(text).toBe('Mail [Adresse] in [lokaler Pfad] mit [entfernt] Privat ‹script>')
    expect(plain('`' + 'x'.repeat(50), 20).match(/`/g)).toHaveLength(2)
  })
  it('stuft Teilergebnisse nicht als bestanden ein', () => {
    expect(verdict('9 von 10 bestanden')).toBe('auffällig')
    expect(verdict('10 von 10')).toBe('bestanden')
    expect(verdict('Windows')).toBe('unbekannt')
  })
})

describe('Notizen im Vault', () => {
  it('führt jeden Eintrag zu Datei und Commit und ändert beim zweiten Lauf nichts', () => {
    const root = vault('Vault')
    expect(update(root, repo).written).toBeGreaterThan(5)
    const tip = git('rev-parse', '--short=12', 'claude/j02-schreiben')
    const decisions = read(root, 'Entscheidungen')
    expect(decisions).toContain('**JSON statt YAML**')
    expect(decisions).toContain('Begründung: Kein Paket nötig')
    expect(decisions).toContain('[[Projektstände/' + tip + '/docs/uebergaben/J02|')
    expect(decisions).toContain('[[Git-Verlauf/' + tip + '|')
    expect(read(root, 'Agenten')).toContain('Derzeit aktiv: unbekannt')
    const task = read(root, 'Kennungen/J02')
    expect(task).toContain('Status: **offen**')
    expect(task).toContain('[[Projektgedächtnis/Agenten/Claude NEXUS 2|')
    expect(task).toContain('Voraussetzungen: [[Projektgedächtnis/Kennungen/J01|J01]] (fertig)')
    expect(task).toContain('Wirkt auf: [[Projektgedächtnis/Kennungen/J03|J03]] (offen)')
    expect(task).toContain('[[Projektgedächtnis/Phasen/Beta 8 Git|')
    // Every link inside the memory has a note and, where given, a block in it.
    const inner = [...read(root, 'Übersicht').matchAll(links), ...task.matchAll(links)]
    expect(inner.length).toBeGreaterThan(20)
    for (const [, name, block] of inner)
      expect(read(root, name)).toContain(block ? ' ^' + block + '\n' : '# ')
    const all = readdirSync(notes(root), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => readFileSync(join(f.parentPath, f.name), 'utf8'))
      .join('\n')
    expect(all).not.toContain('Geheim')
    expect(all).not.toContain('undefined')
    expect(update(root, repo)).toMatchObject({ written: 0, unchanged: true })
  })
  // Without Git, so that the test stays short on a busy computer.
  it('lässt eigene und bearbeitete Notizen unberührt', () => {
    const root = vault('Bearbeitet')
    const file = (name: string) => join(root, name)
    const first = new Map([
      ['A.md', 'a1'],
      ['B.md', 'b1'],
      ['Alt.md', 'alt'],
      ['Berichte/2026-01-01.md', 'Bericht'],
      ['Alt bearbeitet.md', 'alt'],
      ['Ordner/C.md', 'c1'],
    ])
    writeFileSync(file('Eigene.md'), 'Meins')
    writeFileSync(file('B.md'), 'Schon da')
    let r = write(root, first, { files: {} })
    expect(r).toMatchObject({ written: 5, removed: 0, skipped: ['B.md'] })
    writeFileSync(file('A.md'), 'Ergänzt')
    writeFileSync(file('Alt bearbeitet.md'), 'Ergänzt')
    const next = new Map([
      ['A.md', 'a2'],
      ['B.md', 'b2'],
      ['Ordner/C.md', 'c2'],
    ])
    r = write(root, next, { files: r.files })
    expect(r).toMatchObject({ written: 1, removed: 1 })
    expect(r.skipped).toEqual(['A.md', 'B.md', 'Alt bearbeitet.md'])
    const text = (name: string) => readFileSync(file(name), 'utf8')
    expect(['A.md', 'B.md', 'Alt bearbeitet.md', 'Eigene.md', 'Ordner/C.md'].map(text)).toEqual([
      'Ergänzt',
      'Schon da',
      'Ergänzt',
      'Meins',
      'c2',
    ])
    expect(existsSync(file('Alt.md'))).toBe(false)
    expect(text('Berichte/2026-01-01.md')).toBe('Bericht')
    // Deleting the edited file brings the generated one back.
    rmSync(file('A.md'))
    write(root, next, { files: r.files })
    expect(text('A.md')).toBe('a2')
    expect(() => write(root, new Map([['../Fremd.md', 'x']]), { files: {} })).toThrow(/Dateiname/)
  })
  it('erkennt nach einem Abbruch die eigenen Dateien wieder', () => {
    const root = vault('Abbruch')
    const old = write(root, new Map([['A.md', 'a1']]), { files: {} })
    // The run ended after the file was written and before the state was saved.
    const pending = write(root, new Map([['A.md', 'a2']]), { files: old.files }).files
    expect(write(root, new Map([['A.md', 'a3']]), { files: old.files, pending })).toMatchObject({
      written: 1,
      skipped: [],
    })
  })
  it('nennt bearbeitete Notizen in den Prüfhinweisen', () => {
    const root = vault('Hinweis')
    mkdirSync(notes(root))
    writeFileSync(join(notes(root), 'Fehler.md'), 'Ergänzt')
    writeFileSync(state(root), JSON.stringify({ files: { 'Fehler.md': 'frühere Fassung' } }))
    expect(update(root, repo).skipped).toEqual(['Fehler.md'])
    expect(read(root, 'Prüfhinweise')).toContain('`Fehler.md`')
  })
  it('vergleicht mit dem Bericht eines früheren Tages', () => {
    const one = period(undefined, { n: 1 }, '2026-01-01')
    expect(one).toEqual({ day: '2026-01-01' })
    const first = { ...one, last: { n: 1 } }
    // A day without a change on GitHub needs no report.
    expect(period(first, { n: 1 }, '2026-01-02').day).toBe('2026-01-01')
    const two = period(first, { n: 2 }, '2026-01-03')
    expect(two).toEqual({ day: '2026-01-03', base: { n: 1 }, baseDay: '2026-01-01' })
    expect(period({ ...two, last: { n: 2 } }, { n: 3 }, '2026-01-03')).toEqual(two)
  })
  it('berichtet nur Neues und nennt Unbekanntes', () => {
    const m = model()
    const day = '2026-01-03'
    const first = render(m, [], { day, earlier: [] }).get('Berichte/' + day + '.md')
    expect(first).toContain('Erster Bericht')
    expect(first).toContain('Status auf `main` geändert: unbekannt')
    expect(first).toContain('Neue Commits: 3')
    expect(first).toContain('ist als bereit gemeldet und wartet auf die Integration')
    expect(first).toContain('Soll YAML später folgen?')
    expect(first).toContain('Ob ein Agent gerade arbeitet')
    const base = {
      tips: { main: git('rev-parse', 'main'), a: git('rev-parse', 'claude/j02-schreiben') },
      tasks: { J01: 'offen', J02: 'offen' },
      handovers: { J02: 'fertig' },
    }
    const all = render(m, [], { day, base, baseDay: '2026-01-01', earlier: ['2026-01-01'] })
    const next = all.get('Berichte/' + day + '.md')
    expect(next).toContain('Verglichen mit dem Bericht vom 01.01.2026')
    expect(next).toMatch(/J01\]\] von offen auf fertig/)
    expect(next).toContain('noch nicht in `main`: keine')
    expect(next).toContain('Neue Commits: 1')
    expect(all.get('Managementbericht.md')).toContain('Berichte/2026-01-01|01.01.2026')
  })
  it('folgt keinen Verknüpfungen und schreibt nicht in Git-Ordner', () => {
    expect(() => update(repo, repo)).toThrow(/Git-Ordner/)
    expect(existsSync(notes(repo))).toBe(false)
    const root = vault('Verknüpft')
    const own = join(root, 'Privat.md')
    writeFileSync(own, 'Privat')
    mkdirSync(notes(root))
    linkSync(own, join(notes(root), 'Fehler.md'))
    expect(update(root, repo).skipped).toEqual(['Fehler.md'])
    expect(readFileSync(own, 'utf8')).toBe('Privat')
  })
  it('läuft im vorhandenen Abgleich mit und nennt geschützte Notizen', async () => {
    const root = vault('Abgleich')
    mkdirSync(notes(root))
    writeFileSync(join(notes(root), 'Fehler.md'), 'Schon da')
    expect(await remember(root, repo, 'git')).toContain('1 lokal geänderte')
    // The hint about it was not shown yet, so the next run has to write the notes again.
    expect(JSON.parse(readFileSync(state(root), 'utf8')).held).toEqual([])
  })
})
