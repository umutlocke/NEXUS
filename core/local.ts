import type { Local, Model, Level } from '../shared/models'
import type { Usage } from '../shared/tasks'

const origins = { ollama: 'http://127.0.0.1:11434', studio: 'http://127.0.0.1:1234' }
const valid = (s: unknown): s is string =>
  typeof s === 'string' && /^[a-z0-9][a-z0-9_.:-]{0,99}$/i.test(s) && !/cloud/i.test(s)
async function api(p: Local, path: string, signal: AbortSignal, body?: object) {
  const response = await fetch(origins[p] + path, {
    signal,
    redirect: 'error',
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {})
    throw Error('Lokaler Dienst nicht verfügbar oder Zugriff verweigert.')
  }
  return response
}
/** Reads JSON up to 5 MiB. The local port may belong to any program. */
export async function limited(response: Response) {
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of response.body!) {
    size += part.length
    if (size > 5 * 1024 * 1024) throw Error('Antwort des lokalen Dienstes ist zu groß.')
    parts.push(part)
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
export async function discover(p: Local, signal = AbortSignal.timeout(6000)): Promise<Model[]> {
  const json = await limited(await api(p, p === 'ollama' ? '/api/tags' : '/api/v1/models', signal))
  const models: Model[] = []
  for (const m of json.models.slice(0, 100)) {
    if (p === 'studio') {
      if (
        m.type === 'llm' &&
        !m.remote_host &&
        !m.remote_model &&
        Array.isArray(m.loaded_instances)
      )
        for (const instance of m.loaded_instances)
          if (valid(instance.id)) models.push({ name: instance.id, levels: [] })
    } else if (valid(m.name) && !m.remote_host && !m.remote_model && m.size > 0) {
      try {
        const item = await inspect(m.name, signal)
        if (item) models.push(item)
      } catch {
        signal.throwIfAborted()
      }
    }
  }
  return models.sort((a, b) => a.name.localeCompare(b.name))
}
export async function localChat(
  p: Local,
  name: string,
  prompt: string,
  abort: AbortSignal,
  publish: (s: string) => void,
  report?: (u: Usage) => void,
  level?: Level,
) {
  const signal = AbortSignal.any([abort, AbortSignal.timeout(180000)])
  signal.throwIfAborted()
  const model = (await discover(p, signal)).find((m) => m.name === name)
  if (!model || !name) throw Error('Lokales Modell nicht verfügbar. Profil und Modell prüfen.')
  if (level !== undefined && !model.levels.includes(level))
    throw Error('Denkstufe nicht verfügbar.')
  const ollama = p === 'ollama'
  const r = await api(p, ollama ? '/api/chat' : '/v1/chat/completions', signal, {
    model: name,
    stream: true,
    messages: [{ role: 'user', content: prompt }],
    ...(ollama ? { think: level } : { stream_options: { include_usage: true } }),
  })
  let output = '',
    buffer = '',
    done = false,
    finished = false,
    tokens: number | undefined
  function parse(line: string) {
    if (done || !line.trim() || (!ollama && !line.startsWith('data:'))) return
    const raw = ollama ? line : line.slice(5).trim()
    if (raw === '[DONE]' && !ollama) {
      done = finished
      return
    }
    const event = JSON.parse(raw)
    if (event.error || event.done_reason === 'length')
      throw Error('Lokale Antwort fehlgeschlagen oder gekürzt.')
    const part = ollama ? event.message?.content : event.choices?.[0]?.delta?.content
    if (typeof part === 'string' && part) {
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
  const reader = r.body!.getReader(),
    decoder = new TextDecoder()
  try {
    while (!done) {
      const chunk = await reader.read()
      signal.throwIfAborted()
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
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
    report?.({ tokens })
  }
  if (!done || !output.trim() || /<think(?:ing)?>/i.test(output))
    throw Error('Keine vollständige lokale Textantwort.')
  return output
}
