// Writes the project memory into the vault. GitHub stays the source, the task list stays in FREEBUFF.md.
import { randomUUID } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { agents, analyse, collect, digest, openGit, plain } from './project-memory-data.mjs'

export const folderName = 'Projektgedächtnis'
const stateName = '.projektgedaechtnis.json'
const notice =
  '> Automatisch aus GitHub erzeugt. Nicht bearbeiten, eigene Gedanken gehören nach `Eigene Notizen/`.\n' +
  '> Der verbindliche Status steht nur in FREEBUFF.md auf `main`.\n'
const unknown = 'unbekannt'

// ---- Text

const link = (target, label) => '[[' + target + '|' + label.replace(/[[\]|]/g, ' ') + ']]'
const page = (name, label = name) => link(folderName + '/' + name, label)
const commitLink = (c) => link('Git-Verlauf/' + c.id.slice(0, 12), c.id.slice(0, 7))
const row = (list) => '| ' + list.map((c) => String(c).replaceAll('|', '\\|')).join(' | ') + ' |'
const table = (head, rows) =>
  rows.length ? [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n') : 'keine'
const bullets = (rows, none = 'keine') =>
  rows.length ? rows.map((r) => '- ' + r).join('\n') : none
/** Name of a note. Links and Windows allow fewer characters than headings do. */
const safe = (name) =>
  name
    .replace(/[^\p{L}\p{N} ._-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[ ._-]+|[ .]+$/g, '')
const some = (text) => plain(text ?? '') || unknown
const count = (n, one, many) => n + ' ' + (n === 1 ? one : many)

/** Pages as text. The same state of GitHub always gives the same text. */
export function render(m, held = []) {
  const notes = new Map()
  const note = (name, title, ...blocks) =>
    notes.set(
      name + '.md',
      ['# ' + title, notice.trimEnd(), ...blocks.filter(Boolean)].join('\n\n') + '\n',
    )
  /** Leads to the file as exported by scripts-vault.mjs and to the commit of this version. */
  const source = (v) => {
    const ref =
      v.refs.find((r) => r.name === 'main') ??
      v.refs.find((r) => r.name === m.gathering?.name) ??
      v.refs[0]
    const target = 'Projektstände/' + ref.tip.slice(0, 12) + '/' + v.path.replace(/\.md$/, '')
    return (
      link(target, v.path.replace(/^docs\/(?:agentenverlauf\/)?|\.md$/g, '')) +
      ' (' +
      ref.name +
      ', ' +
      commitLink(v.commit) +
      ')'
    )
  }
  // The table of R1 to R7 has no phase heading.
  const phaseName = (phase) => phase || 'Gegenprüfung R1 bis R7'
  const phaseLink = (phase) => page('Phasen/' + safe(phaseName(phase)), phaseName(phase))
  const taskLink = (id) => (m.byId.has(id) ? page('Kennungen/' + id, id) : id)
  const agentLink = (name) => (name ? page('Agenten/' + safe(name), name) : unknown)
  const status = (t) => {
    const more = []
    if (t.handover?.proposed && t.handover.proposed !== t.state)
      more.push('Übergabe: ' + t.handover.proposed)
    if (t.later && t.later.status !== t.status) more.push(m.gathering.name + ': ' + t.later.status)
    return t.status + (more.length ? ' (' + more.join(', ') + ')' : '')
  }
  const needs = (t) =>
    t.needs
      .map(
        (n) =>
          taskLink(n.id) +
          ' ' +
          n.status +
          (n.soon === 'gathered'
            ? ', auf dem Integrationsbranch vorhanden'
            : n.soon
              ? ', auf eigenem Branch gemeldet'
              : ''),
      )
      .join('; ')

  // Tasks
  const group = (name) => m.tasks.filter((t) => t.group === name)
  const groups = [
    ['fertig', 'Abgeschlossen'],
    ['integration', 'Bereit gemeldet oder auf dem Integrationsbranch'],
    ['zugewiesen', 'In Bearbeitung, soweit belegt'],
    ['blockiert', 'Blockiert durch andere Aufgaben'],
    ['frei', 'Offen, ohne erkannte Voraussetzung'],
    ['mensch', 'Offen, nur durch Menschen möglich'],
  ]
  const taskRows = (list) =>
    table(
      ['Kennung', 'Ziel', 'Status', 'Priorität', 'Voraussetzung offen', 'Branch'],
      list.map((t) => [
        taskLink(t.id),
        t.goal,
        status(t),
        t.priority,
        needs(t) || '–',
        t.branch?.name ?? '–',
      ]),
    )
  note(
    'Aufgabenstand',
    'Aufgabenstand',
    'Diese Ansicht ist keine zweite Aufgabenliste. Sie ordnet die Zeilen aus FREEBUFF.md. Änderungen gehören dorthin.',
    ...groups.map(
      ([key, title]) =>
        '## ' +
        title +
        '\n\n' +
        (key === 'zugewiesen'
          ? 'Belegt sind Zuteilung oder eigener Branch. Ob gerade jemand daran arbeitet, ist unbekannt.\n\n'
          : key === 'integration'
            ? 'Der Agent meldet Bereitschaft oder die Arbeit liegt auf dem Integrationsbranch. Teilweise Umgesetztes kann dabei sein.\n\n'
            : key === 'frei'
              ? 'Voraussetzungen, die nur im Fließtext stehen, erkennt die Auswertung nicht immer.\n\n'
              : '') +
        taskRows(group(key)),
    ),
  )

  // Agents
  const ofAgent = (name) => ({
    planned: m.plan.assigned.filter((a) => a.agent === name),
    later: m.gathering ? m.proposedPlan.assigned.filter((a) => a.agent === name) : [],
    branches: m.branches.filter((b) => b.agent === name),
    logs: m.logs.filter((l) => l.agent === name),
    handovers: m.handovers.filter((h) => (h.agent ?? h.ref?.agent) === name),
  })
  const names = [...new Set([...agents, ...m.logs.map((l) => l.agent)])]
  const plans = (list) =>
    list.map((a) => a.text + (a.branch ? ' (`' + a.branch + '`)' : '')).join('; ')
  const agentFacts = (name) => {
    const a = ofAgent(name)
    return bullets([
      'Auftrag laut `main`: ' + (plans(a.planned) || unknown),
      ...(a.later.length && plans(a.later) !== plans(a.planned)
        ? ['Auftrag laut `' + m.gathering.name + '`, noch nicht in main: ' + plans(a.later)]
        : []),
      'Übergaben: ' + (a.handovers.map((h) => source(h.from)).join(', ') || 'keine'),
      'Verlauf: ' + (a.logs.length ? count(a.logs.length, 'Datei', 'Dateien') : 'keiner'),
      'Offene Branches: ' +
        (a.branches
          .filter((b) => !b.merged)
          .map((b) => '`' + b.name + '` (Zuordnung: ' + b.agentFrom + ')')
          .join(', ') || 'keine'),
      'Derzeit aktiv: ' + unknown,
    ])
  }
  note(
    'Agenten',
    'Zuständigkeiten der Agenten',
    'Ob ein Agent gerade arbeitet, ist aus GitHub nicht zu erkennen und bleibt **unbekannt**. Der letzte Commit ist nur ein Datum.',
    ...names.map((name) => '## ' + agentLink(name) + '\n\n' + agentFacts(name)),
  )

  // Branches
  const day = (time) => new Date(time * 1000).toISOString().slice(0, 10)
  const branchRow = (b) => [
    '`' + b.name + '`',
    agentLink(b.agent),
    commitLink({ id: b.tip }) + ' ' + day(b.time),
    b.left ?? 0,
    b.conflicts === undefined
      ? '–'
      : b.conflicts === null
        ? unknown
        : b.conflicts.map((f) => '`' + f + '`').join(', ') || 'keine',
    m.handovers.find((h) => h.branch === b.name)?.ready ?? unknown,
  ]
  const branchHead = [
    'Branch',
    'Agent',
    'Letzter Commit',
    'Eigene Commits',
    'Konflikte mit ' + m.target.name,
    'Bereit laut Übergabe',
  ]
  const apart = m.branches.filter((b) => !b.merged)
  note(
    'Branches',
    'Branches',
    'Hauptstand: ' +
      commitLink({ id: m.main.tip }) +
      '.' +
      (m.gathering
        ? ' Aktueller Integrationsbranch: `' +
          m.gathering.name +
          '` ' +
          commitLink({ id: m.gathering.tip }) +
          ', ' +
          count(m.gathering.left, 'Commit', 'Commits') +
          ' vor main.'
        : ' Kein offener Integrationsbranch.'),
    '## Noch nirgends integriert\n\n' +
      table(branchHead, apart.filter((b) => !b.gathered && b !== m.gathering).map(branchRow)),
    '## Auf dem Integrationsbranch, noch nicht in main\n\n' +
      bullets(
        apart.filter((b) => b.gathered).map((b) => '`' + b.name + '` · ' + (b.agent ?? unknown)),
      ),
    '## Vollständig in main\n\n' +
      bullets(m.branches.filter((b) => b.merged).map((b) => '`' + b.name + '`')),
  )

  // Decisions and errors
  const about = (e) => e.ids.map(taskLink).join(', ') || unknown
  const byAgent = (list, text) => {
    const found = [...new Set(list.map((e) => e.agent ?? ''))].sort()
    return found.map(
      (name) =>
        '## ' +
        (name || 'Agent unbekannt') +
        '\n\n' +
        list
          .filter((e) => (e.agent ?? '') === name)
          .map(text)
          .join('\n'),
    )
  }
  const entry = (e, facts) =>
    '- **' +
    e.title +
    '** ^' +
    e.key +
    '\n' +
    [...facts, ['Aufgabe', about(e)], ['Quelle', source(e.from)]]
      .map(([k, v]) => '    - ' + k + ': ' + v)
      .join('\n')
  note(
    'Entscheidungen',
    'Entscheidungen und Begründungen',
    'Fehlt eine Begründung in der Spalte oder dem Feld dafür, steht hier „unbekannt“. Sie kann trotzdem im Text der Entscheidung stehen.',
    ...byAgent(m.decisions, (e) =>
      entry(e, [
        ...(e.fact ? [['Wahl', some(e.fact)]] : []),
        ...(e.note ? [['Text', some(e.note)]] : []),
        ['Begründung', some(e.reason)],
        ...(e.rejected ? [['Verworfen', some(e.rejected)]] : []),
      ]),
    ),
  )
  note(
    'Fehler',
    'Fehler und dokumentierte Lösungen',
    ...byAgent(m.errors, (e) =>
      entry(e, [
        ...(e.fact ? [['Symptom', some(e.fact)]] : []),
        ...(e.note ? [['Text', some(e.note)]] : []),
        ['Ursache', some(e.cause)],
        ['Lösung', some(e.fix)],
      ]),
    ),
  )

  // Tests
  const testRows = (key) =>
    table(
      ['Aufgabe', 'Prüfung', 'Ergebnis im Wortlaut', 'Quelle'],
      m.tests
        .filter((t) => t.verdict === key)
        .map((t) => [taskLink(t.id), t.title, t.result ?? 'siehe Prüfung', source(t.from)]),
    )
  note(
    'Tests',
    'Testergebnisse und offene Prüfungen',
    'Ergebnisse stammen aus den Übergaben und gelten für den Stand des jeweiligen Agenten. Hier wurde nichts ausgeführt. Die Einteilung folgt Stichworten, maßgeblich ist der Wortlaut.',
    '## Auffällig oder nicht geprüft\n\n' + testRows('auffällig'),
    '## Ohne eindeutiges Ergebnis\n\n' + testRows('unbekannt'),
    '## Bestanden\n\n' + testRows('bestanden'),
  )

  // Commits
  note(
    'Commits',
    'Commits je Aufgabe',
    'Zugeordnet ist ein Commit, wenn sein Titel oder der Verlauf einer Übergabe die Kennung nennt. Andere Commits stehen im Ordner `Git-Verlauf`.',
    ...m.tasks
      .filter((t) => t.commits.length)
      .map(
        (t) =>
          '## ' +
          t.id +
          ' · ' +
          t.goal +
          '\n\n' +
          bullets(
            t.commits.map(
              (c) =>
                day(c.time) +
                ' ' +
                commitLink(c) +
                ' ' +
                c.subject +
                (c.main ? '' : ' (nicht in main)'),
            ),
          ),
      ),
  )

  // Findings
  const findings = (list) =>
    bullets(
      list.map(
        (f) =>
          plain(f.text, 900) +
          (f.from.length ? ' · ' + f.from.slice(0, 4).map(source).join(', ') : ''),
      ),
    )
  const previews = m.handovers
    .filter((h) => h.differs)
    .map((h) => ({ text: h.differs, from: [h.from] }))
  note(
    'Prüfhinweise',
    'Prüfhinweise',
    'Regeln haben diese Stellen gefunden. Sie entscheiden nichts. Beide Seiten bleiben sichtbar.',
    '## Widersprüche\n\n' + findings(m.contradictions),
    '## Konflikte zwischen Branches\n\n' + findings(m.conflicts),
    '## Fehlende Angaben\n\n' + findings(m.gaps),
    '## Doppelte oder abweichende Fassungen\n\n' + findings(m.duplicates),
    '## Status eilt der Aufgabenliste voraus\n\nDas ist bis zur Integration erwartet.\n\n' +
      findings(previews),
    held.length &&
      '## Lokal geänderte Notizen\n\nDiese Dateien wurden bearbeitet und werden deshalb nicht mehr aktualisiert. Eigenen Text nach `Eigene Notizen/` verschieben und die Datei löschen, dann entsteht sie neu.\n\n' +
        bullets(held.map((f) => '`' + f + '`')),
  )

  // One page per task, agent and phase. Decisions and errors keep their text in one place.
  const entryLink = (name) => (e) => link(folderName + '/' + name + '#^' + e.key, plain(e.title, 140))
  const openPoint = (e) =>
    e.title + (e.next ? ' · Nächster Schritt: ' + plain(e.next) : '') + ' · ' + source(e.from)
  const people = (t) => [
    ...new Set(
      [
        ...t.assigned.map((a) => a.agent),
        t.handover?.agent ?? t.handover?.ref?.agent,
        ...t.logs.map((l) => l.agent),
      ].filter(Boolean),
    ),
  ]
  for (const t of m.tasks) {
    const has = (e) => e.ids.includes(t.id)
    const refs = (list) =>
      list
        .map((id) => taskLink(id) + ' (' + (m.byId.get(id)?.status ?? unknown) + ')')
        .join(', ') || 'keine erkannt'
    note(
      'Kennungen/' + t.id,
      t.id + ' · ' + t.goal,
      bullets([
        'Status: **' + t.status + '** laut ' + source(t.from),
        ...(t.handover
          ? [
              'Übergabe: ' + (t.handover.proposal ?? 'Status ' + unknown),
              'Bereit zur Integration: ' + (t.handover.ready ?? unknown),
            ]
          : []),
        ...(t.later && t.later.status !== t.status
          ? ['Auf `' + m.gathering.name + '`, noch nicht in main: ' + t.later.status]
          : []),
        'Priorität: ' + t.priority,
        'Phase: ' + phaseLink(t.phase),
        'Beteiligte Agenten: ' + (people(t).map(agentLink).join(', ') || unknown),
        'Voraussetzungen: ' + refs(t.after),
        'Wirkt auf: ' + refs(m.tasks.filter((o) => o.after.includes(t.id)).map((o) => o.id)),
        'Branch: ' + (t.handover?.branch ? '`' + t.handover.branch + '`' : unknown),
      ]),
      '## Dokumente\n\n' +
        bullets(
          [...(t.handover ? [t.handover.from] : []), ...t.logs.map((l) => l.from)].map(source),
        ),
      '## Entscheidungen\n\n' + bullets(m.decisions.filter(has).map(entryLink('Entscheidungen'))),
      '## Fehler und Lösungen\n\n' + bullets(m.errors.filter(has).map(entryLink('Fehler'))),
      '## Prüfungen\n\n' +
        bullets(
          m.tests
            .filter((c) => c.id === t.id)
            .map((c) => c.verdict + ' · ' + c.title + (c.result ? ' · ' + c.result : '')),
          unknown,
        ),
      '## Offene Punkte\n\n' + bullets(m.open.filter(has).map(openPoint), 'keine dokumentiert'),
      '## Commits\n\n' +
        bullets(
          t.commits.map(
            (c) => commitLink(c) + ' ' + c.subject + (c.main ? '' : ' (nicht in main)'),
          ),
          'keine zugeordnet',
        ),
    )
  }
  for (const name of names) {
    const own = (e) => e.agent === name
    const mine = m.tasks.filter((t) => people(t).includes(name))
    note(
      'Agenten/' + safe(name),
      name,
      agentFacts(name),
      '## Aufgaben\n\nLaut Zuteilung, Übergabe oder Verlauf beteiligt.\n\n' +
        bullets(mine.map((t) => taskLink(t.id) + ' · ' + t.goal + ' · ' + status(t))),
      '## Verlauf\n\n' +
        bullets(
          ofAgent(name).logs.map((l) => source(l.from)),
          'Kein Agentenverlauf auf GitHub.',
        ),
      '## Entscheidungen\n\n' + bullets(m.decisions.filter(own).map(entryLink('Entscheidungen'))),
      '## Fehler und Lösungen\n\n' + bullets(m.errors.filter(own).map(entryLink('Fehler'))),
      '## Offene Punkte\n\n' + bullets(m.open.filter(own).map(openPoint), 'keine dokumentiert'),
    )
  }
  const phases = [...new Set(m.tasks.map((t) => t.phase))].map((phase) => {
    const list = m.tasks.filter((t) => t.phase === phase)
    const done = list.filter((t) => t.state === 'fertig').length + ' von ' + list.length
    note(
      'Phasen/' + safe(phaseName(phase)),
      phaseName(phase),
      done + ' Aufgaben sind auf `main` fertig.',
      taskRows(list),
      '## Beteiligte Agenten\n\n' +
        bullets([...new Set(list.flatMap(people))].sort().map(agentLink), unknown),
    )
    return phaseLink(phase) + ' · ' + done + ' fertig'
  })

  note(
    'Übersicht',
    'NEXUS · Projektgedächtnis',
    'Hauptstand ' +
      commitLink({ id: m.main.tip }) +
      ' vom ' +
      day(m.main.time) +
      (m.gathering
        ? '. Integrationsbranch `' +
          m.gathering.name +
          '` ' +
          commitLink({ id: m.gathering.tip }) +
          ' vom ' +
          day(m.gathering.time) +
          ', noch nicht in main.'
        : '.'),
    '## Gesamtstatus\n\n' +
      (m.tasks.length
        ? table(
            ['Aufgaben', 'Anzahl', 'Kennungen'],
            groups.map(([key, title]) => [
              title,
              group(key).length,
              group(key)
                .map((t) => taskLink(t.id))
                .join(', ') || '–',
            ]),
          )
        : 'Aufgabenliste nicht gefunden. Der Status ist **unbekannt**.'),
    '## Agenten\n\n' + names.map(agentLink).join(' · '),
    '## Entwicklungsphasen\n\n' + bullets(phases),
    '## Ansichten\n\n' +
      bullets([
        page('Aufgabenstand') + ' · abgeschlossen, offen, in Bearbeitung, blockiert',
        page('Agenten') + ' · Zuständigkeiten',
        page('Branches') +
          ' · ' +
          count(
            apart.filter((b) => !b.gathered && b !== m.gathering).length,
            'Branch',
            'Branches',
          ) +
          ' noch nirgends integriert',
        page('Entscheidungen') + ' · ' + m.decisions.length,
        page('Fehler') + ' · ' + m.errors.length,
        page('Tests') + ' · ' + m.tests.length,
        page('Commits') + ' · je Aufgabe',
        page('Prüfhinweise') +
          ' · ' +
          (m.contradictions.length + m.conflicts.length + m.gaps.length + m.duplicates.length),
      ]),
  )
  return notes
}

// ---- Files

function folder(path) {
  if (!existsSync(path)) mkdirSync(path)
  const stat = lstatSync(path)
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Kein regulärer Ordner: ' + path)
  return path
}
function save(path, text) {
  const temp = path + '.' + randomUUID()
  writeFileSync(temp, text, { flag: 'wx' })
  renameSync(temp, path)
}
function content(path) {
  if (!existsSync(path)) return
  const stat = lstatSync(path)
  // A link could lead to a private note.
  if (!stat.isFile() || stat.nlink !== 1) return null
  return readFileSync(path, 'utf8')
}
const safeName = (name) =>
  !name.includes('..') && name.split('/').every((p) => /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(p))
/** State of the last run. Without it every existing file counts as edited by the user. */
function load(out) {
  try {
    const state = JSON.parse(content(join(out, stateName)))
    if (state && typeof state.files === 'object' && state.files) return state
  } catch {}
  return { files: {} }
}
/** Files that are no longer as this program wrote them. */
function changed(out, state) {
  return Object.keys(state.files)
    .filter(safeName)
    .filter((name) => {
      const text = content(join(out, name))
      return (
        text !== undefined &&
        (text === null || ![state.files[name], state.pending?.[name]].includes(digest(text)))
      )
    })
    .sort()
}
/** Writes what changed. Files edited by the user stay as they are, foreign files are never touched. */
export function write(out, notes, state) {
  const pending = Object.fromEntries([...notes].map(([name, text]) => [name, digest(text)]))
  const before = { ...state, files: state.files, pending }
  const mine = (name, text) =>
    text !== null && [state.files[name], state.pending?.[name]].includes(digest(text))
  save(join(out, stateName), JSON.stringify(before))
  const files = {}
  const skipped = []
  let written = 0
  let removed = 0
  for (const [name, text] of notes) {
    if (!safeName(name)) throw Error('Dateiname prüfen: ' + name)
    const parts = name.split('/')
    parts.pop()
    parts.reduce((dir, part) => folder(join(dir, part)), out)
    const path = join(out, name)
    const now = content(path)
    if (now !== undefined && now !== text && !mine(name, now)) {
      skipped.push(name)
      // Remembered, so that the file stays known as edited.
      files[name] = state.files[name] ?? pending[name]
      continue
    }
    if (now !== text) {
      save(path, text)
      written++
    }
    files[name] = pending[name]
  }
  for (const name of Object.keys(state.files)) {
    if (notes.has(name) || !safeName(name)) continue
    const path = join(out, name)
    const now = content(path)
    if (now === undefined) continue
    if (mine(name, now)) {
      unlinkSync(path)
      removed++
    } else {
      files[name] = state.files[name]
      skipped.push(name)
    }
  }
  return { files, written, removed, skipped }
}

const version = () =>
  digest(
    ['./project-memory.mjs', './project-memory-data.mjs']
      .map((f) => readFileSync(new URL(f, import.meta.url), 'utf8'))
      .join('\n'),
  )
/** Brings the folder in the vault up to date with the branches known to this repository. */
export function update(vault, repo, gitPath = 'git') {
  const root = resolve(vault)
  if (!existsSync(root) || !lstatSync(root).isDirectory() || lstatSync(root).isSymbolicLink())
    throw Error('Vault prüfen')
  // The memory must not end up in a commit, it would become a second task list.
  for (let dir = root; ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git')))
      throw Error('Der Vault darf nicht in einem Git-Ordner liegen.')
    if (dir === dirname(dir)) break
  }
  const git = openGit(gitPath, repo)
  const input = digest(
    version() + git('for-each-ref', '--format=%(refname) %(objectname)', 'refs/remotes/origin'),
  )
  const out = folder(join(root, folderName))
  const state = load(out)
  const held = changed(out, state)
  const complete = Object.keys(state.files).every((name) => existsSync(join(out, name)))
  if (state.input === input && complete && JSON.stringify(held) === JSON.stringify(state.held))
    return { written: 0, removed: 0, skipped: held, unchanged: true }
  const model = analyse(collect(git))
  const result = write(out, render(model, held), state)
  save(
    join(out, stateName),
    JSON.stringify({ files: result.files, held: result.skipped.toSorted(), input }),
  )
  return { ...result, unchanged: false }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , vault, repo = fileURLToPath(new URL('.', import.meta.url)), gitPath = 'git'] =
    process.argv
  try {
    if (!vault) throw Error('Ordner des NEXUS Vault angeben.')
    const r = update(vault, repo, gitPath)
    console.log(r.written, 'Notizen geschrieben,', r.removed, 'entfernt')
    for (const name of r.skipped) console.log('Lokal geändert, nicht ersetzt:', name)
  } catch (e) {
    console.error(
      e.message.startsWith('Command failed') ? 'Git-Auswertung fehlgeschlagen' : e.message,
    )
    process.exitCode = 1
  }
}
