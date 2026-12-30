import { it, expect, afterEach, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import type { Entry, Outcome, Work } from '../core/queue'
import { initialQueue } from '../shared/queue'
import type { Invoke } from '../core/harness'

let db: History
afterEach(() => {
  vi.useRealTimers()
  db?.close()
})
const tick = () => new Promise((r) => setImmediate(r))
/** A job that ends only when the test says so, or when it is aborted. */
function job(extra: Partial<Entry> = {}, work: Partial<Work> = {}) {
  const item = extra.item ?? randomUUID()
  let end!: (o?: Outcome) => void
  let signal: AbortSignal | undefined
  const dropped: string[] = []
  const added = db.queue.add(
    { kind: 'Aufgabe', ...extra, item },
    {
      run: (s) => {
        signal = s
        return new Promise((resolve) => {
          end = (o = { state: 'fertig' }) => resolve(o)
          s.addEventListener('abort', () =>
            resolve({ state: s.reason === 'halt' ? 'pausiert' : 'abgebrochen' }),
          )
        })
      },
      drop: (state, reason) => dropped.push(state + ' · ' + reason),
      ...work,
    },
  )
  return {
    ...added,
    item,
    dropped,
    end: async (o?: Outcome) => {
      end(o)
      await added.done
    },
    get signal() {
      return signal
    },
    get started() {
      return !!signal
    },
  }
}
const row = (id: string) => db.queue.view().jobs.find((j) => j.id === id)
const signal = () => new AbortController().signal
const call = (item: string, project = '', invoke: Invoke = async () => 'ok', p = 'claude') =>
  db.usage.track({ source: 'Aufgabe', item, project }, invoke)(
    p as 'claude',
    '',
    signal(),
    () => {},
  )

it('startet nacheinander in der Reihenfolge des Einreihens', async () => {
  db = new History(':memory:')
  const [a, b, c] = [job(), job(), job()]
  expect([a.started, b.started, c.started]).toEqual([true, false, false])
  expect(row(b.id)).toMatchObject({ state: 'wartet', reason: 'Wartet auf einen freien Platz' })
  await a.end()
  expect([b.started, c.started]).toEqual([true, false])
  await b.end()
  expect(c.started).toBe(true)
  await c.end()
  expect(db.queue.view().jobs).toEqual([])
})
it('hält die eingestellte Parallelität und trennt Aufträge derselben Spur', async () => {
  db = new History(':memory:')
  db.queue.configure({ ...initialQueue, parallel: 2 })
  const a = job({ kind: 'Chat', lane: 'raum' })
  const same = job({ kind: 'Chat', lane: 'raum' })
  const other = job()
  const last = job()
  expect([a.started, same.started, other.started, last.started]).toEqual([true, false, true, false])
  await other.end()
  expect([same.started, last.started]).toEqual([false, true])
  await a.end()
  expect(same.started).toBe(true)
})
it('nimmt denselben Auftrag nie doppelt an, auch nicht direkt in der Datenbank', async () => {
  db = new History(':memory:')
  const a = job()
  expect(() => job({ item: a.item })).toThrow('läuft bereits')
  const b = job()
  expect(() => job({ item: b.item })).toThrow('bereits in der Warteschlange')
  expect(() =>
    db.inspect((raw) =>
      raw.exec(
        "INSERT INTO jobs(id,kind,item,project,state,created) VALUES('x','Aufgabe','" +
          b.item +
          "','','wartet',0)",
      ),
    ),
  ).toThrow(/UNIQUE/)
  await a.end({ state: 'pausiert', reason: 'Grenze' })
  await b.end()
  // Taking it up again continues the same job.
  const again = job({ item: a.item })
  expect(again.id).toBe(a.id)
  expect(row(a.id)).toMatchObject({ state: 'läuft', attempts: 2, reason: '' })
})
it('begrenzt die Länge der Warteschlange', () => {
  db = new History(':memory:')
  for (let i = 0; i < 51; i++) job()
  expect(() => job()).toThrow('voll')
  expect(db.queue.size).toBe(50)
})
it('reserviert ein gemeinsames Limit für den laufenden Auftrag', async () => {
  db = new History(':memory:')
  db.queue.configure({ ...initialQueue, parallel: 4 })
  db.usage.save({ scope: 'all', hours: 0, calls: 0, tokens: 10, usd: 0 })
  const spend: Invoke = async (_p, _t, _s, _f, _m, report) => {
    report?.({ tokens: 10 })
    return 'ok'
  }
  const a = job()
  const b = job()
  expect(b.started).toBe(false)
  expect(row(b.id)?.reason).toContain('gemeinsames Limit')
  await call(a.item, '', spend)
  await a.end()
  expect(b.started).toBe(true)
  await expect(call(b.item, '', spend)).rejects.toThrow('Tokenlimit erreicht')
  expect(db.usage.totals().tokens).toBe(10)
})
it('reserviert je Projekt und lässt andere Projekte weiterarbeiten', () => {
  db = new History(':memory:')
  db.queue.configure({ ...initialQueue, parallel: 4 })
  db.usage.save({ scope: 'none', hours: 0, calls: 0, tokens: 10, usd: 0 })
  const [a, b, c] = [job(), job(), job({ project: randomUUID() })]
  expect([a.started, b.started, c.started]).toEqual([true, false, true])
})
it('überschreitet ein Aufruflimit auch bei gleichzeitigen Starts nicht', async () => {
  db = new History(':memory:')
  db.usage.save({ scope: 'all', hours: 0, calls: 3, tokens: 0, usd: 0 })
  const results = await Promise.allSettled(
    Array.from({ length: 10 }, () => call(randomUUID(), '', async () => (await tick(), 'ok'))),
  )
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3)
  expect(db.usage.totals().calls).toBe(3)
})
it('zählt Runden über den Auftrag und seine Folgeaufträge hinweg', async () => {
  db = new History(':memory:')
  db.queue.configure({ ...initialQueue, parallel: 3, rounds: 3 })
  const a = job({ kind: 'Chat' })
  await call(a.item)
  const b = job({ parent: a.id })
  await call(b.item)
  await b.end()
  const c = job({ kind: 'Chat', parent: b.id })
  await call(c.item)
  await expect(call(c.item)).rejects.toThrow('Rundenlimit')
  // New user input starts a new count.
  const d = job()
  await call(d.item)
})
it('verhindert Schleifen über Chat und Board hinweg', async () => {
  db = new History(':memory:')
  db.queue.configure({ ...initialQueue, parallel: 4 })
  const chat = job({ kind: 'Chat' })
  const task = job({ parent: chat.id })
  await chat.end()
  expect(() => job({ kind: 'Chat', item: chat.item, parent: task.id })).toThrow('Endlosschleife')
  expect(() => job({ parent: randomUUID() })).toThrow('fehlt')
  expect(db.queue.view().jobs).toHaveLength(1)
})
it('pausiert einen Auftrag, der nie starten kann, und lässt die übrigen laufen', async () => {
  db = new History(':memory:')
  const a = job()
  const stuck = job(
    {},
    {
      ready: () => {
        throw Error('Gegenseitige Blockade')
      },
    },
  )
  let open = 'Wartet auf Abnahme'
  const later = job({}, { ready: () => open })
  const b = job()
  await a.end()
  expect(stuck.dropped).toEqual(['pausiert · Gegenseitige Blockade'])
  expect(row(stuck.id)?.state).toBe('pausiert')
  // The waiting job does not hold up the one behind it.
  expect(b.started).toBe(true)
  expect(row(later.id)?.reason).toBe('Wartet auf Abnahme')
  await b.end()
  expect(row(later.id)?.reason).toBe('Wartet auf Abnahme')
  open = ''
  db.queue.pump()
  expect(later.started).toBe(true)
})
it('beendet einen Auftrag am Zeitlimit', async () => {
  vi.useFakeTimers()
  db = new History(':memory:')
  const a = job({ seconds: 5 })
  await vi.advanceTimersByTimeAsync(4999)
  expect(a.signal!.aborted).toBe(false)
  await vi.advanceTimersByTimeAsync(2)
  expect(a.signal!.reason).toBe('zeit')
  // A longer own limit never exceeds the common one.
  db.queue.configure({ ...initialQueue, seconds: 60 })
  const b = job({ seconds: 900 })
  await vi.advanceTimersByTimeAsync(60001)
  expect(b.signal!.reason).toBe('zeit')
})
it('startet nach Stopp nichts nach, bis der Benutzer freigibt', async () => {
  db = new History(':memory:')
  const a = job()
  const b = job()
  db.queue.stop()
  await a.done
  expect(b.started).toBe(false)
  expect(db.queue.view()).toMatchObject({ held: true })
  expect(row(b.id)?.reason).toBe('Warteschlange angehalten')
  db.queue.release()
  expect(b.started).toBe(true)
  // Without waiting jobs there is nothing to hold.
  db.queue.stop()
  expect(db.queue.held).toBe(false)
})
it('hält beim Notstopp alles an und lässt keinen Rest von selbst starten', async () => {
  db = new History(':memory:')
  const a = job()
  const b = job()
  db.queue.halt()
  await a.done
  await b.done
  expect(b.started).toBe(false)
  expect(b.dropped).toEqual(['pausiert · Notstopp vor dem Start.'])
  db.queue.pump()
  db.queue.release()
  await tick()
  expect(db.queue.view().jobs.map((j) => j.state)).toEqual(['pausiert', 'pausiert'])
})
it('wartet, solange die App gesperrt ist', () => {
  db = new History(':memory:')
  let busy = true
  db.queue.blocked = () => busy
  const a = job()
  expect(a.started).toBe(false)
  busy = false
  db.queue.pump()
  expect(a.started).toBe(true)
})
it('entfernt wartende und verwirft pausierte Aufträge', async () => {
  db = new History(':memory:')
  const a = job()
  const b = job()
  db.queue.cancel(b.id)
  await b.done
  expect(b.dropped).toEqual(['abgebrochen · Vom Benutzer entfernt.'])
  await a.end({ state: 'Fehler' })
  expect(row(a.id)?.state).toBe('Fehler')
  db.queue.cancel(a.id)
  expect(db.queue.view().jobs).toEqual([])
  expect(() => db.queue.resumable(a.id)).toThrow()
})
it('pausiert nach einem Neustart alles und gibt Obsidian-Aufträge nicht frei', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'nexus-queue-')), 'db')
  db = new History(path)
  db.queue.configure({ ...initialQueue, parallel: 2 })
  const ran = job()
  const secret = job({ kind: 'Auftrag', secret: true })
  const waits = job()
  db.close()
  db = new History(path)
  expect(db.queue.settings().parallel).toBe(2)
  expect(db.queue.view().jobs.map((j) => [j.id, j.state, j.reason])).toEqual([
    [ran.id, 'pausiert', 'NEXUS wurde während der Ausführung beendet.'],
    [waits.id, 'pausiert', 'NEXUS wurde vor dem Start beendet.'],
  ])
  expect(() => db.queue.resumable(secret.id)).toThrow()
  expect(db.queue.resumable(ran.id)).toEqual({ kind: 'Aufgabe', item: ran.item })
  // A second start changes nothing.
  db.close()
  db = new History(path)
  expect(db.queue.view().jobs).toHaveLength(2)
})
it('wiederholt nur lokale Aufrufe und zählt jeden Versuch', async () => {
  vi.useFakeTimers()
  db = new History(':memory:')
  db.queue.configure({ ...initialQueue, retries: 2 })
  const broken = vi.fn(async () => {
    throw Error('Dienst weg')
  })
  await expect(call('online', '', broken)).rejects.toThrow('Dienst weg')
  expect(broken).toHaveBeenCalledTimes(1)
  expect(db.usage.uncertain('online')).toBe(true)
  const failed = expect(call('lokal', '', broken, 'ollama')).rejects.toThrow('Dienst weg')
  await vi.advanceTimersByTimeAsync(3000)
  await failed
  expect(broken).toHaveBeenCalledTimes(4)
  expect(db.usage.totals().calls).toBe(4)
  expect(db.usage.uncertain('lokal')).toBe(false)
  let first = true
  const flaky = call(
    'b',
    '',
    async () => {
      if (!first) return 'da'
      first = false
      throw Error('kurz weg')
    },
    'studio',
  )
  await vi.advanceTimersByTimeAsync(1000)
  expect(await flaky).toBe('da')
})
it('prüft Limits vor jeder Wiederholung und bricht das Warten ab', async () => {
  vi.useFakeTimers()
  db = new History(':memory:')
  db.usage.save({ scope: 'each', hours: 0, calls: 1, tokens: 0, usd: 0 })
  const broken = vi.fn(async () => {
    throw Error('weg')
  })
  const limited = expect(call('a', '', broken, 'ollama')).rejects.toThrow('Aufruflimit')
  await vi.advanceTimersByTimeAsync(1000)
  await limited
  expect(broken).toHaveBeenCalledTimes(1)
  const control = new AbortController()
  const pending = expect(
    db.usage.track({ source: 'Direkt', item: 'b' }, broken)('ollama', '', control.signal, () => {}),
  ).rejects.toThrow()
  await vi.advanceTimersByTimeAsync(10)
  control.abort('halt')
  await pending
  expect(broken).toHaveBeenCalledTimes(2)
})
it('verweigert das Löschen von Verläufen, solange Aufträge warten', async () => {
  db = new History(':memory:')
  const a = job()
  const b = job()
  expect(() => db.removeHistory(0)).toThrow('Warteschlange')
  db.queue.cancel(b.id)
  await a.end()
  expect(db.removeHistory(0)).toEqual({ runs: 0, rooms: 0, tasks: 0 })
})
