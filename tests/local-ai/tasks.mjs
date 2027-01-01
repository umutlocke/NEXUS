// Made-up tasks with automatic scoring from 0 to 1. No project, chat or user data.
import { spawn } from 'node:child_process'

const number = (text) => {
  const found = [...text.matchAll(/Antwort:\D{0,5}(-?\d[\d.]*(?:,\d+)?)/gi)].at(-1)?.[1]
  return found === undefined ? undefined : Number(found.replace(/\./g, '').replace(',', '.'))
}
/** Last complete JSON value of the wanted kind, with or without a code block. */
export function json(text, open = '{') {
  const close = open === '{' ? '}' : ']'
  const end = text.lastIndexOf(close)
  for (
    let start = text.lastIndexOf(open, end);
    start >= 0;
    start = text.lastIndexOf(open, start - 1)
  ) {
    try {
      return JSON.parse(text.slice(start, end + 1))
    } catch {
      if (start === 0) return
    }
  }
}
const share = (checks) => checks.filter(Boolean).length / checks.length
const math = (id, question, result) => ({
  id,
  group: 'Mathematik',
  prompt: question + '\nRechne sorgfältig. Letzte Zeile genau: Antwort: <Zahl>',
  score: (text) => Number(number(text) === result),
  sample: 'Antwort: ' + result,
})

/**
 * Runs model code in a child process. Node 26 blocks files, network and further processes there.
 * Returns the share of passed cases.
 */
export function runCode(text, name, cases) {
  const code = [...text.matchAll(/```\w*\r?\n([\s\S]*?)```/g)].at(-1)?.[1] ?? text
  const inner = `${code}\n;JSON.stringify(${JSON.stringify(cases.map((c) => c[0]))}.map((input) => {
    try { return JSON.stringify(${name}(input)) ?? 'undefined' } catch { return 'Fehler' } }))`
  const script = `process.stdout.write(String(require('node:vm').runInNewContext(
    ${JSON.stringify(inner)}, {}, { timeout: 1000 })))`
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--permission', '--max-old-space-size=64', '-'], {
      env: {},
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
      timeout: 8000,
    })
    let output = ''
    child.stdout.on('data', (part) => {
      output += part
      if (output.length > 100000) child.kill()
    })
    child.stdin.on('error', () => {})
    child.on('error', () => resolve(0))
    child.on('close', () => {
      try {
        const results = JSON.parse(output)
        resolve(share(cases.map((c, i) => results[i] === JSON.stringify(c[1]))))
      } catch {
        resolve(0)
      }
    })
    child.stdin.end(script)
  })
}

const report = `Am 14. März fiel im Lager Nordhafen um 6:40 Uhr der Etikettendrucker aus. Dadurch blieben 312 Bestellungen liegen. Das Team um Schichtleiterin Mira Feld schrieb die Etiketten zunächst von Hand und schaffte so 90 Sendungen. Gegen 11 Uhr traf ein Ersatzgerät aus dem Lager Südtor ein. Bis zum Abend waren alle Bestellungen verschickt. Ursache war ein defektes Netzteil, das seit Wochen Aussetzer hatte. Die Reparatur kostet 840 Euro. Das Lager hält künftig ein zweites Gerät bereit und prüft Netzteile einmal im Quartal. Kunden erhielten eine Nachricht über die Verzögerung, Beschwerden gab es keine.`
const summary =
  'Im Lager Nordhafen fiel am 14. März der Etikettendrucker wegen eines defekten Netzteils aus. 312 Bestellungen blieben liegen und gingen dank Ersatzgerät bis zum Abend raus. Künftig steht ein zweites Gerät bereit.'

const mails = [
  ['Auf der Abrechnung steht der Betrag doppelt.', 'Rechnung'],
  ['Das Programm schließt sich beim Speichern.', 'Technik'],
  ['Mein Paket liegt seit vier Tagen im Verteilzentrum.', 'Versand'],
  ['Vielen Dank, die Beratung war großartig!', 'Lob'],
  ['Bitte ändern Sie die Umsatzsteuernummer auf dem Beleg.', 'Rechnung'],
  ['Nach dem Update bleibt der Bildschirm schwarz.', 'Technik'],
  ['Der Karton kam an, aber beim falschen Nachbarn.', 'Versand'],
  ['Die Lastschrift wurde trotz Kündigung eingezogen.', 'Rechnung'],
  ['Die Anmeldung meldet immer Fehler 403.', 'Technik'],
  ['So freundlich wurde mir selten geholfen.', 'Lob'],
]

const places = ['Halle A', 'Halle B', 'Halle C', 'Halle D']
function longReport() {
  let seed = 7
  const next = (max) => (seed = (seed * 48271) % 2147483647) % max
  const faults = Object.fromEntries(places.map((p) => [p, 0]))
  const lines = []
  for (let day = 1; day <= 60; day++) {
    const place = places[next(4)]
    const count = 1 + next(6)
    // Day 23 is corrected further down.
    faults[place] += day === 23 ? 9 : count
    lines.push(
      `Tag ${day}: In ${place} wurden ${count} Störungen gezählt. Die Temperatur lag bei ${17 + next(8)} Grad, ${20 + next(30)} Aufträge wurden abgeschlossen, und die Schicht meldete keine weiteren Besonderheiten.`,
    )
    if (day === 37)
      lines.push('Hinweis: Ab Tag 38 leitet Jonas Brandt die Schicht, vorher war es Lea Sommer.')
    if (day === 52)
      lines.push('Korrektur zu Tag 23: Es waren 9 Störungen, der frühere Wert war falsch.')
  }
  const most = places.toSorted((a, b) => faults[b] - faults[a])
  return { text: lines.join('\n'), faults, most }
}
export const long = longReport()

const agents = {
  Ada: { skills: ['Code'], max: 2 },
  Ben: { skills: ['Recherche', 'Text'], max: 2 },
  Cem: { skills: ['Text'], max: 1 },
  Dana: { skills: ['Prüfung'], max: 2 },
}
const jobs = {
  A1: ['Code', 'Fehler im Anmeldeformular beheben'],
  A2: ['Recherche', 'Drei Datenbanken vergleichen'],
  A3: ['Text', 'Hilfetext zur Anmeldung schreiben'],
  A4: ['Prüfung', 'Ergebnis von A1 prüfen'],
  A5: ['Code', 'Automatischen Test zu A1 schreiben'],
  A6: ['Text', 'Ankündigung formulieren'],
  A7: ['Prüfung', 'Quellen aus A2 prüfen'],
}
function assignment(text) {
  const plan = json(text)
  if (!plan || Object.keys(plan).some((id) => !jobs[id])) return 0
  const load = {}
  for (const name of Object.values(plan)) load[name] = (load[name] ?? 0) + 1
  return share(
    Object.entries(jobs).map(([id, [skill]]) => {
      const agent = Object.hasOwn(agents, plan[id]) && agents[plan[id]]
      return agent && agent.skills.includes(skill) && load[plan[id]] <= agent.max
    }),
  )
}

export const tasks = [
  math('mathe-1', 'Berechne 17 × 24 − 96 ÷ 8.', 396),
  math(
    'mathe-2',
    'In einem Lager stehen 480 Kisten. 35 Prozent werden verschickt, danach kommen 57 neue an. Wie viele Kisten stehen im Lager?',
    369,
  ),
  math(
    'mathe-3',
    'Drei Maschinen fertigen in 4 Stunden 180 Teile. Wie viele Teile fertigen fünf gleiche Maschinen in 6 Stunden?',
    450,
  ),
  {
    id: 'zusammenfassung',
    group: 'Zusammenfassung',
    prompt: `Fasse den Text in höchstens 50 Wörtern zusammen. Nenne Ort, Datum, Ursache, Zahl der liegen gebliebenen Bestellungen und die künftige Maßnahme. Gib nur die Zusammenfassung aus.\n\n${report}`,
    score(text) {
      const facts = [
        /Nordhafen/i,
        /14\.\s*(März|3\.)/i,
        /Netzteil/i,
        /\b312\b/,
        /zweite|Ersatz|Quartal/i,
      ]
      const known = new Set(report.match(/\d+/g))
      return (
        0.6 * share(facts.map((f) => f.test(text))) +
        0.2 * Number(text.trim().split(/\s+/).length <= 50) +
        0.2 * Number((text.match(/\d+/g) ?? []).every((n) => known.has(n) || n === '3'))
      )
    },
    sample: summary,
  },
  {
    id: 'klassifizierung',
    group: 'Klassifizierung',
    prompt: `Ordne jede Nachricht genau einer Gruppe zu: Rechnung, Technik, Versand oder Lob. Gib nur ein JSON-Array mit ${mails.length} Gruppennamen in der Reihenfolge der Nachrichten aus.\n\n${mails.map(([m], i) => `${i + 1}. ${m}`).join('\n')}`,
    score(text) {
      const list = json(text, '[')
      return Array.isArray(list) && list.length === mails.length
        ? share(mails.map(([, group], i) => list[i] === group))
        : 0
    },
    sample: JSON.stringify(mails.map((m) => m[1])),
  },
  {
    id: 'code-intervalle',
    group: 'Programmierung',
    prompt:
      'Schreibe eine JavaScript-Funktion verbinde(intervalle). Sie erhält ein Array aus [Start, Ende] und gibt überlappende oder sich berührende Intervalle zusammengefasst und aufsteigend sortiert zurück. Gib nur einen Codeblock ohne Beispielaufruf aus.',
    score: (text) =>
      runCode(text, 'verbinde', [
        [
          [
            [1, 3],
            [2, 6],
            [8, 10],
          ],
          [
            [1, 6],
            [8, 10],
          ],
        ],
        [
          [
            [5, 7],
            [1, 5],
          ],
          [[1, 7]],
        ],
        [[], []],
        [
          [
            [1, 10],
            [2, 3],
          ],
          [[1, 10]],
        ],
        [
          [
            [10, 12],
            [2, 4],
            [3, 5],
          ],
          [
            [2, 5],
            [10, 12],
          ],
        ],
      ]),
    sample:
      '```js\nfunction verbinde(l) {\n  const r = []\n  for (const [a, b] of [...l].sort((x, y) => x[0] - y[0])) {\n    const z = r.at(-1)\n    if (z && a <= z[1]) z[1] = Math.max(z[1], b)\n    else r.push([a, b])\n  }\n  return r\n}\n```',
  },
  {
    id: 'code-dauer',
    group: 'Programmierung',
    prompt:
      'Schreibe eine JavaScript-Funktion minuten(text). Sie wandelt Angaben wie "1h 30m", "2h" oder "45m" in eine Zahl von Minuten um. Stunden stehen immer vor Minuten. Bei jeder anderen Eingabe, auch bei leerem Text, gibt sie null zurück. Gib nur einen Codeblock ohne Beispielaufruf aus.',
    score: (text) =>
      runCode(text, 'minuten', [
        ['1h 30m', 90],
        ['2h', 120],
        ['45m', 45],
        ['', null],
        ['abc', null],
        ['30m 1h', null],
      ]),
    sample:
      '```js\nfunction minuten(t) {\n  const m = /^(?:(\\d+)h)?(?:(?:^|\\s+)(\\d+)m)?$/.exec(t)\n  return m && t ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : null\n}\n```',
  },
  {
    id: 'langer-text',
    group: 'Langer Text',
    prompt: `Lies den Bericht und beachte spätere Korrekturen. Gib nur ein JSON-Objekt aus mit den Feldern "leitung_tag_40" (Name), "stoerungen_tag_23" (Zahl) und "meiste_stoerungen" (Halle mit der höchsten Summe aller Störungen, zum Beispiel "Halle A").\n\n${long.text}`,
    score(text) {
      const answer = json(text)
      return share([
        answer?.leitung_tag_40 === 'Jonas Brandt',
        answer?.stoerungen_tag_23 === 9,
        answer?.meiste_stoerungen === long.most[0],
      ])
    },
    sample: JSON.stringify({
      leitung_tag_40: 'Jonas Brandt',
      stoerungen_tag_23: 9,
      meiste_stoerungen: long.most[0],
    }),
  },
  {
    id: 'verteilung-rollen',
    group: 'Aufgabenverteilung',
    prompt: `Verteile alle Aufgaben auf die Agenten. Jeder Agent übernimmt nur Aufgaben zu seinen Fähigkeiten und höchstens die genannte Anzahl. Gib nur ein JSON-Objekt aus, zum Beispiel {"A1":"Name"}.\n\nAgenten:\n${Object.entries(
      agents,
    )
      .map(([n, a]) => `- ${n}: ${a.skills.join(', ')}, höchstens ${a.max}`)
      .join('\n')}\n\nAufgaben:\n${Object.entries(jobs)
      .map(([id, [skill, title]]) => `- ${id}: ${title} (${skill})`)
      .join('\n')}`,
    score: assignment,
    sample: '{"A1":"Ada","A2":"Ben","A3":"Ben","A4":"Dana","A5":"Ada","A6":"Cem","A7":"Dana"}',
  },
  {
    ...math(
      'verteilung-zeit',
      'Zwei Agenten bearbeiten fünf Aufgaben, jeder immer nur eine zur selben Zeit. A dauert 30 Minuten, B 20, C 20 und beginnt erst nach A, D 40 und beginnt erst nach B, E 10 und beginnt erst nach C und D. Nach wie vielen Minuten ist frühestens alles fertig?',
      70,
    ),
    group: 'Aufgabenverteilung',
  },
]
