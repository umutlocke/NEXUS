import type { Local, Model, Level } from '../shared/models'
import type { Usage } from '../shared/tasks'
import { validLocalModelId } from '../shared/local-models'
import {
  LocalTimeoutError,
  LocalTimeoutWatchdog,
  localAbortError,
  resolveLocalTimeouts,
  type LocalTimeoutConfig,
} from './local-timeouts'

const origins = { ollama: 'http://127.0.0.1:11434', studio: 'http://127.0.0.1:1234' }
const labels = { ollama: 'Ollama', studio: 'LM Studio' } as const

/** The answer hit the token or context limit. The same request would end there again. */
export class LocalLengthError extends Error {
  constructor() {
    super(
      'Die lokale Antwort wurde gekürzt, weil das Token- oder Kontextlimit des Modells erreicht ist. Anfrage kürzen oder das Modell mit mehr Kontext laden.',
    )
    this.name = 'LocalLengthError'
  }
}
/** The service clearly reported a lack of memory. A second later there is rarely more. */
export class LocalMemoryError extends Error {
  constructor() {
    super(
      'Zu wenig Speicher für das lokale Modell. Andere Programme schließen, weniger Kontext einstellen oder ein kleineres Modell laden.',
    )
    this.name = 'LocalMemoryError'
  }
}
const memoryPattern =
  /out of (?:\w+ )?memory|(?:insufficient|not enough|requires more) (?:\w+ )?(?:memory|vram|resources)|(?:failed|unable) to allocate/i
/** The service text only selects the message. It may name paths or contents and is never shown. */
function serviceError(error: unknown, otherwise: string) {
  const text =
    typeof error === 'string' ? error : (error as { message?: unknown } | null | undefined)?.message
  return typeof text === 'string' && memoryPattern.test(text)
    ? new LocalMemoryError()
    : Error(otherwise)
}
async function api(p: Local, path: string, signal: AbortSignal, body?: object) {
  let response: Response
  try {
    response = await fetch(origins[p] + path, {
      signal,
      redirect: 'error',
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Connection: 'close' },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    if (signal.aborted) throw localAbortError(signal)
    throw Error(labels[p] + ' ist nicht erreichbar. Verbindung zum lokalen Dienst fehlgeschlagen.')
  }
  if (!response.ok || !response.body) {
    // A service may keep the connection open after an error. Do not wait for its end.
    const body = response.body ? await limited(response, 1000).catch(() => undefined) : undefined
    if (signal.aborted) throw localAbortError(signal)
    throw serviceError(body?.error, 'Lokaler Dienst nicht verfügbar oder Zugriff verweigert.')
  }
  return response
}
/**
 * Reads JSON up to 5 MiB. The local port may belong to any program.
 * With `ms` it stops reading after that time and uses what has arrived.
 */
export async function limited(response: Response, ms?: number) {
  const reader = response.body!.getReader()
  const cancel = () => void reader.cancel().catch(() => {})
  const timer = ms === undefined ? undefined : setTimeout(cancel, ms)
  const parts: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > 5 * 1024 * 1024) throw Error('Antwort des lokalen Dienstes ist zu groß.')
      parts.push(value)
    }
  } catch (error) {
    cancel()
    throw error
  } finally {
    clearTimeout(timer)
  }
  return JSON.parse(Buffer.concat(parts).toString())
}
async function inspect(name: string, signal: AbortSignal) {
  const info = await limited(await api('ollama', '/api/show', signal, { model: name }))
  if (
    info.remote_model ||
    info.remote_host ||
    info.details?.format !== 'gguf' ||
    !info.capabilities?.includes('completion') ||
    !Object.keys(info.model_info ?? {}).length
  )
    return
  const values: unknown[] = Array.isArray(info.thinking?.values) ? info.thinking.values : []
  const levels = values.filter((v): v is Level =>
    ['low', 'medium', 'high', true, false].includes(v as Level),
  )
  return { name, levels }
}
export async function discover(
  p: Local,
  signal?: AbortSignal,
  timeouts?: Partial<LocalTimeoutConfig>,
): Promise<Model[]> {
  const config = resolveLocalTimeouts(timeouts)
  const own = signal ? undefined : new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  if (own) {
    timer = setTimeout(
      () => own.abort(new LocalTimeoutError('discovery', config.discoveryMs)),
      config.discoveryMs,
    )
  }
  const active = signal ?? own!.signal
  try {
    if (active.aborted) throw localAbortError(active)
    const json = await limited(
      await api(p, p === 'ollama' ? '/api/tags' : '/api/v1/models', active),
    )
    const models: Model[] = []
    const seen = new Set<string>()
    const add = (model: Model) => {
      if (seen.has(model.name)) return
      seen.add(model.name)
      models.push(model)
    }
    for (const m of json.models.slice(0, 100)) {
      if (p === 'studio') {
        if (
          m.type === 'llm' &&
          !m.remote_host &&
          !m.remote_model &&
          Array.isArray(m.loaded_instances)
        )
          for (const instance of m.loaded_instances)
            if (
              instance &&
              !instance.remote_host &&
              !instance.remote_model &&
              validLocalModelId('studio', instance.id)
            )
              add({ name: instance.id, levels: [] })
      } else if (
        validLocalModelId('ollama', m.name) &&
        !m.remote_host &&
        !m.remote_model &&
        m.size > 0
      ) {
        try {
          const item = await inspect(m.name, active)
          if (item) add(item)
        } catch {
          if (active.aborted) throw localAbortError(active)
        }
      }
    }
    return models.sort((a, b) => a.name.localeCompare(b.name))
  } catch (error) {
    if (active.aborted) throw localAbortError(active)
    throw error
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
export async function localChat(
  p: Local,
  name: string,
  prompt: string,
  abort: AbortSignal,
  publish: (s: string) => void,
  report?: (u: Usage) => void,
  level?: Level,
  timeouts?: Partial<LocalTimeoutConfig>,
) {
  if (abort.aborted) throw localAbortError(abort)
  if (!name || !validLocalModelId(p, name)) throw Error('Ungültige lokale Modellkennung.')
  const config = resolveLocalTimeouts(timeouts)
  const watchdog = new LocalTimeoutWatchdog(abort, config)
  const label = labels[p]
  const ollama = p === 'ollama'
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  let streamStarted = false
  let output = '',
    buffer = '',
    done = false,
    finished = false,
    cut = false,
    tokens: number | undefined
  const decoder = new TextDecoder()
  function parse(line: string) {
    if (done || !line.trim() || (!ollama && !line.startsWith('data:'))) return
    const raw = ollama ? line : line.slice(5).trim()
    if (raw === '[DONE]' && !ollama) {
      done = finished
      return
    }
    let event: any
    try {
      event = JSON.parse(raw)
    } catch {
      throw Error('Ungültige Antwort vom lokalen Dienst.')
    }
    if (!event || typeof event !== 'object') throw Error('Ungültige Antwort vom lokalen Dienst.')
    if (event.error) throw serviceError(event.error, 'Lokale Antwort fehlgeschlagen.')
    // Read on to the end, the used tokens may arrive in a later event.
    if (event.done_reason === 'length' || event.choices?.[0]?.finish_reason === 'length')
      cut = finished = true
    const part = ollama ? event.message?.content : event.choices?.[0]?.delta?.content
    if (typeof part === 'string' && part) {
      if (part.trim()) watchdog.progress()
      output += part
      if (output.length > 48000) throw Error('Antwort zu lang.')
      if (/<think(?:ing)?>/i.test(output)) throw Error('Getrennte Textausgabe erforderlich.')
      publish(output)
    }
    if (ollama && event.done === true) {
      done = true
      if (
        [event.prompt_eval_count, event.eval_count].every((v) => Number.isSafeInteger(v) && v >= 0)
      )
        tokens = event.prompt_eval_count + event.eval_count
    }
    if (!ollama) {
      if (event.choices?.[0]?.finish_reason === 'stop') finished = true
      if (Number.isSafeInteger(event.usage?.total_tokens) && event.usage.total_tokens >= 0)
        tokens = event.usage.total_tokens
    }
  }
  try {
    const signal = watchdog.signal
    const model = (await discover(p, signal)).find((m) => m.name === name)
    if (!model) throw Error('Lokales Modell nicht verfügbar. Profil und Modell prüfen.')
    if (level !== undefined && !model.levels.includes(level))
      throw Error('Denkstufe nicht verfügbar.')
    watchdog.restartConnect()
    const r = await api(p, ollama ? '/api/chat' : '/v1/chat/completions', signal, {
      model: name,
      stream: true,
      messages: [{ role: 'user', content: prompt }],
      ...(ollama ? { think: level } : { stream_options: { include_usage: true } }),
    })
    reader = r.body!.getReader()
    streamStarted = true
    watchdog.connected()
    watchdog.throwIfStopped()
    while (!done) {
      let chunk: ReadableStreamReadResult<Uint8Array>
      try {
        chunk = await reader.read()
      } catch {
        watchdog.throwIfStopped()
        throw Error(label + ' hat die Verbindung während der Antwort unterbrochen.')
      }
      watchdog.throwIfStopped()
      buffer += decoder.decode(chunk.value, { stream: !chunk.done })
      if (buffer.length > 2000000) throw Error('Lokaler Datenstrom zu groß.')
      const lines = buffer.split('\n')
      buffer = lines.pop()!
      for (const line of lines) parse(line)
      if (chunk.done) {
        parse(buffer)
        break
      }
    }
    watchdog.throwIfStopped()
    if (cut) throw new LocalLengthError()
    if (!done) throw Error(label + ' hat die Verbindung vor dem Ende der Antwort geschlossen.')
    if (!output.trim() || /<think(?:ing)?>/i.test(output))
      throw Error('Keine vollständige lokale Textantwort.')
    return output
  } catch (error) {
    watchdog.throwIfStopped()
    throw error
  } finally {
    watchdog.dispose()
    if (reader) {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
    if (streamStarted) report?.({ tokens })
  }
}
