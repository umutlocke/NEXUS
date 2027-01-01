import { afterEach, expect, it, vi } from 'vitest'
import { LocalLengthError, LocalMemoryError } from '../core/local'
import { LocalTimeoutError } from '../core/local-timeouts'
import type { Local } from '../shared/models'
import { ollamaLine, sse } from './local-models-helpers'
import { closeBeds, createBed, type ChatHandler } from './local-routing-fixtures'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  closeBeds()
})
const names = { studio: 'qwen/test', ollama: 'mini' }
/** A chat call the way NEXUS makes it, with usage log and repeats, against simulated services. */
async function ask(provider: Local, chat: ChatHandler, retries = 2) {
  const bed = createBed()
  bed.services.studio.add(names.studio)
  bed.services.ollama.set(names.ollama, { levels: [] })
  await bed.refresh()
  bed.queueRetries(retries)
  bed.services.resetCalls()
  bed.services.chat = chat
  vi.useFakeTimers()
  const invoke = bed.db.usage.track({ source: 'Chat', item: 'x' }, (...args) =>
    bed.providers.invoke(...args),
  )
  const result = invoke(
    provider,
    'Frage',
    new AbortController().signal,
    () => {},
    names[provider],
  ).catch((e) => e)
  await vi.advanceTimersByTimeAsync(20_000)
  return { result: await result, asked: bed.services.chatCalls().length, used: bed.usage() }
}
const reply = (provider: Local, reason: string) =>
  new Response(
    provider === 'studio'
      ? sse({ choices: [{ delta: { content: 'Nur der Anf' } }] }) +
          sse({ choices: [{ delta: {}, finish_reason: reason }] }) +
          sse({ choices: [], usage: { total_tokens: 4096 } }) +
          'data: [DONE]\n\n'
      : ollamaLine({ message: { content: 'Nur der Anf' } }) +
          ollamaLine({ done: true, done_reason: reason, prompt_eval_count: 4000, eval_count: 96 }),
  )

it.each(['studio', 'ollama'] as const)(
  'benennt eine gekürzte Antwort, zählt ihre Token und fragt nicht erneut · %s',
  async (provider) => {
    const { result, asked, used } = await ask(provider, () => reply(provider, 'length'))
    expect(result).toBeInstanceOf(LocalLengthError)
    expect(result.message).toContain('gekürzt')
    expect(asked).toBe(1)
    expect(used).toMatchObject([{ state: 'Fehler', tokens: 4096 }])
    closeBeds()
    vi.useRealTimers()
    expect((await ask(provider, () => reply(provider, 'stop'))).result).toBe('Nur der Anf')
  },
)
it('meldet die Kürzung auch ohne Verbrauch und Abschlusszeichen', async () => {
  const { result } = await ask(
    'studio',
    () => new Response(sse({ choices: [{ delta: { content: 'A' }, finish_reason: 'length' }] })),
  )
  expect(result).toBeInstanceOf(LocalLengthError)
})
it('fragt nach einer Zeitüberschreitung nicht erneut an', async () => {
  vi.stubEnv('NEXUS_LOCAL_CONNECT_TIMEOUT_MS', '1000')
  const { result, asked } = await ask(
    'studio',
    ({ init }) =>
      new Promise((_, reject) =>
        init.signal!.addEventListener('abort', () => reject(init.signal!.reason), { once: true }),
      ),
  )
  expect(result).toBeInstanceOf(LocalTimeoutError)
  expect(asked).toBe(1)
})
it('fragt nach erkanntem Speichermangel nicht erneut an', async () => {
  for (const answer of [
    () => Response.json({ error: 'out of memory' }, { status: 500 }),
    () => new Response(sse({ error: { message: 'failed to allocate buffer' } })),
  ]) {
    const { result, asked, used } = await ask('studio', answer)
    expect(result).toBeInstanceOf(LocalMemoryError)
    expect(asked).toBe(1)
    expect(used).toHaveLength(1)
    closeBeds()
    vi.useRealTimers()
  }
})
it('wiederholt unklare Serverfehler wie bisher', async () => {
  const { result, asked } = await ask('studio', () =>
    Response.json({ error: 'internal error while reading memory map' }, { status: 500 }),
  )
  expect(result).not.toBeInstanceOf(LocalMemoryError)
  expect(asked).toBe(3)
})
it('wiederholt andere lokale Fehler wie bisher', async () => {
  let count = 0
  const { result, asked } = await ask('studio', () =>
    ++count < 3
      ? new Response('{"error":"kurz gestört"}', { status: 503 })
      : reply('studio', 'stop'),
  )
  expect(result).toBe('Nur der Anf')
  expect(asked).toBe(3)
})
it('benennt Speichermangel ohne Texte des Dienstes', async () => {
  const path = ' C:\\Users\\geheim\\modell.gguf'
  for (const text of [
    'model requires more system memory (40.1 GiB) than is available (12.0 GiB)',
    'CUDA error: out of memory',
    'Model loading was stopped due to insufficient system resources',
    'failed to allocate compute buffers',
  ]) {
    for (const answer of [
      () => Response.json({ error: text + path }, { status: 500 }),
      () => Response.json({ error: { message: text + path } }, { status: 500 }),
      () => new Response(sse({ error: { message: text + path } })),
    ]) {
      const { result } = await ask('studio', answer, 0)
      expect(result.message, text).toContain('Zu wenig Speicher')
      expect(result.message).not.toMatch(/geheim|GiB|CUDA/)
      closeBeds()
      vi.useRealTimers()
    }
  }
})
it('behält die allgemeine Meldung bei unbekannten und unlesbaren Fehlern', async () => {
  for (const answer of [
    () => new Response('<html>geheim</html>', { status: 500 }),
    () => Response.json({ error: 'geheim' }, { status: 404 }),
    () => Response.json(null, { status: 500 }),
    () => new Response(null, { status: 500 }),
  ]) {
    const { result } = await ask('studio', answer, 0)
    expect(result.message).toBe('Lokaler Dienst nicht verfügbar oder Zugriff verweigert.')
    closeBeds()
    vi.useRealTimers()
  }
})
it('ordnet die neuen Meldungen beim Ausfallprofil ein wie bisher', async () => {
  for (const answer of [
    () => reply('studio', 'length'),
    () => Response.json({ error: 'out of memory' }, { status: 500 }),
  ]) {
    const bed = createBed()
    bed.services.studio.add(names.studio)
    await bed.refresh()
    const owner = bed.add('studio', names.studio, { name: 'Lokal', tier: 'low' })
    const spare = bed.add('codex', 'codex-mini', { name: 'Reserve', tier: 'low' })
    const task = bed.task('Antwort', 'Kurz', {
      owner: owner.id,
      routing: { localOnly: false, pool: [owner.entry, spare.entry], fallback: spare.id },
    })
    bed.queueRetries(3)
    bed.services.resetCalls()
    bed.services.chat = answer
    await bed.run(bed.runner(), task)
    expect(bed.taskById(task.id).checkpoint?.outage).toBe('Verbindungs- oder Anbieterfehler')
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(0)
    // After the release the fallback profile takes over at once, without asking the local model.
    await bed.run(bed.runner(), task, 'resume')
    expect(bed.taskById(task.id).outputs?.[0].name).toBe('Reserve')
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(1)
    closeBeds()
  }
})
it.each(['studio', 'ollama'] as const)(
  'wartet bei einem Fehler von %s nicht auf das Ende der Verbindung',
  async (provider) => {
    let canceled = 0
    const open = (text: string) => () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(text))
          },
          cancel() {
            canceled++
          },
        }),
        { status: 500 },
      )
    const memory = await ask(provider, open('{"error":"out of memory"}'))
    expect(memory.result).toBeInstanceOf(LocalMemoryError)
    expect(memory.asked).toBe(1)
    const unclear = await ask(provider, open('Fehler'), 0)
    expect(unclear.result.message).toContain('nicht verfügbar')
    expect(canceled).toBe(2)
  },
)
