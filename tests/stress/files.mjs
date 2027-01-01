// Large project folders and many notes in the real window. Generated files only.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { median, scaled, seed, temporary } from './data.mjs'
import { alive, ended, launch, started } from './window.mjs'

const temp = temporary('files')
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1048576,
    env: {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
    },
  })
await seed(temp.dir, { ...scaled(1), notes: 4000 })
// 20,000 tracked files, one folder at the display limit, 40 nested folders and 3,000 new files.
const root = join(temp.dir, 'gross')
const fill = (dir, n) => {
  mkdirSync(dir, { recursive: true })
  for (let i = 0; i < n; i++) writeFileSync(join(dir, 'datei-' + i + '.txt'), 'Inhalt ' + i + '\n')
}
for (let i = 0; i < 180; i++) fill(join(root, 'paket-' + i), 100)
fill(join(root, 'flach'), 2000)
fill(join(root, 'zuviel'), 2001)
fill(join(root, ...Array.from({ length: 40 }, (_, i) => 'e' + i)), 5)
git(root, 'init', '-q', '-b', 'main')
git(root, 'add', '-A')
git(root, 'commit', '-q', '-m', 'Basis')
for (let i = 0; i < 1000; i++)
  writeFileSync(join(root, 'paket-' + (i % 180), 'datei-' + (i % 100) + '.txt'), 'Neu ' + i + '\n')
fill(join(root, 'neu'), 3000)

const report = []
try {
  const { app, page, errors } = await launch(temp.dir)
  try {
    await app.evaluate(({ dialog }, dir) => {
      dialog.showMessageBoxSync = () => 1
      dialog.showOpenDialogSync = () => [dir]
      globalThis.probe = { worst: 0, last: performance.now() }
      setInterval(() => {
        const now = performance.now()
        probe.worst = Math.max(probe.worst, now - probe.last)
        probe.last = now
      }, 5)
    }, root)
    const measure = async (name, work, times = 5) => {
      await app.evaluate(() => (probe.worst = 0))
      const list = []
      let note = ''
      for (let i = 0; i < times; i++) {
        const start = performance.now()
        note = await work(i)
        list.push(performance.now() - start)
      }
      await page.waitForTimeout(50)
      report.push({
        vorgang: name,
        medianMs: Math.round(median(list)),
        maxMs: Math.round(Math.max(...list)),
        hauptprozessLaengsteMs: Math.round(await app.evaluate(() => probe.worst)),
        ergebnis: note,
      })
    }
    const call = (name, input) =>
      page.evaluate(
        ([name, input]) =>
          window.nexus[name](input).then(
            (value) => ({ value }),
            (error) => ({ error: String(error).split('Error: ').pop() }),
          ),
        [name, input],
      )
    const id = (await call('pickProject')).value.find((p) => p.root.endsWith('gross')).id
    const count = (r) => r.error ?? r.value.length + ' Einträge'
    await measure('Hauptordner', async () => count(await call('entries', { id, path: '' })))
    await measure('Ordner mit 2.000 Dateien', async () =>
      count(await call('entries', { id, path: 'flach' })),
    )
    await measure('Ordner mit 2.001 Dateien', async () =>
      count(await call('entries', { id, path: 'zuviel' })),
    )
    await measure('40 Ebenen tief', async () =>
      count(
        await call('entries', {
          id,
          path: Array.from({ length: 40 }, (_, i) => 'e' + i).join('/'),
        }),
      ),
    )
    await measure('Git-Status', async () => {
      const r = await call('gitStatus', id)
      return r.error ?? r.value.changes.length + ' Änderungen'
    })
    const open = (name, check, arg) =>
      page.evaluate(
        async ([name, check, arg]) => {
          Array.from(document.querySelectorAll('button'))
            .find((b) => b.textContent.trim() === name)
            .click()
          await window.when(new Function('arg', 'return ' + check).bind(null, arg), name)
          document.body.offsetHeight
        },
        [name, check, arg],
      )
    await measure('Wissen öffnen, 4.000 Notizen', async () => {
      await page.getByRole('button', { name: 'Neuer Auftrag', exact: true }).click()
      await open('Wissen', "document.querySelectorAll('.library button').length > 50")
      return page.evaluate(() => document.querySelectorAll('.library *').length + ' DOM-Elemente')
    })
    await measure('Notizen durchsuchen', async (i) =>
      count(await call('notes', { query: 'Notiz ' + i })),
    )
    assert.deepEqual(errors, [])
  } finally {
    await app.close()
  }
} finally {
  for (const pid of started) if (alive(pid)) process.kill(pid, 'SIGKILL')
  await ended([...started])
  await temp.remove()
}
console.table(report)
if (process.env.NEXUS_REPORT)
  writeFileSync(process.env.NEXUS_REPORT, JSON.stringify(report, null, 2))
console.log('Stress files OK')
