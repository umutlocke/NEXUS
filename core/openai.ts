import type { Secrets } from './secrets'
import { processes } from './processes'
import type { Usage } from '../shared/tasks'
import { apiModel, type Level } from '../shared/models'

export async function openai(
  secrets: Pick<Secrets, 'use'>,
  prompt: string,
  signal: AbortSignal,
  publish: (s: string) => void,
  model: string,
  report?: (u: Usage) => void,
  level?: Level,
) {
  const selection = apiModel(model)
  if (
    !selection ||
    (selection.level && level !== undefined && level !== selection.level) ||
    (level !== undefined && !['low', 'medium', 'high'].includes(String(level)))
  )
    throw Error('OpenAI API: Modell oder Denkstufe nicht unterstützt.')
  model = selection.model
  level = selection.level ?? level
  signal.throwIfAborted()
  return secrets.use('openai', async (key) => {
    const timeout = AbortSignal.timeout(180000)
    const stop = AbortSignal.any([signal, timeout])
    processes.guard()
    stop.throwIfAborted()
    let usage: Usage = {}
    let problem = 'Verbindung unterbrochen oder Antwort ungültig.'
    try {
      const response = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        redirect: 'error',
        signal: stop,
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          input: prompt,
          model,
          stream: true,
          store: false,
          reasoning: level ? { effort: level } : undefined,
        }),
      })
      if (
        !response.ok ||
        !response.body ||
        !response.headers.get('content-type')?.startsWith('text/event-stream')
      ) {
        if (response.status === 401 || response.status === 403)
          problem = 'Schlüssel oder Berechtigung prüfen.'
        if (response.status === 429) problem = 'Kontingent oder Anfragelimit erreicht.'
        await response.body?.cancel()
        throw Error()
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8', { fatal: true })
      let pending = '',
        output = '',
        bytes = 0
      try {
        while (true) {
          const { value, done } = await reader.read()
          stop.throwIfAborted()
          if (done) throw Error()
          if ((bytes += value.length) > 16_000_000) throw Error()
          const frames = (pending + decoder.decode(value, { stream: true })).split(/\r?\n\r?\n/)
          pending = frames.pop()!
          for (const frame of frames) {
            const data = frame
              .split(/\r?\n/)
              .filter((l) => l.startsWith('data:'))
              .map((l) => l.slice(5))
              .join('\n')
            if (!data) continue
            const event = JSON.parse(data)
            if (event.type === 'response.output_text.delta') {
              if (typeof event.delta !== 'string') throw Error()
              if (
                output.length + event.delta.length > 1000000 ||
                (output.slice(-key.length) + event.delta).includes(key)
              )
                throw Error()
              output += event.delta
              publish(output)
            }
            if (
              ['response.failed', 'response.incomplete', 'response.completed', 'error'].includes(
                event.type,
              )
            ) {
              const n = event.response?.usage?.total_tokens
              if (Number.isSafeInteger(n) && n >= 0) usage = { tokens: n }
              if (
                event.type !== 'response.completed' ||
                event.response?.status !== 'completed' ||
                !output.trim()
              ) {
                problem = 'Antwort nicht vollständig.'
                throw Error()
              }
              return output
            }
          }
        }
      } finally {
        await reader.cancel().catch(() => {})
      }
    } catch {
      signal.throwIfAborted()
      throw Error('OpenAI API: ' + (timeout.aborted ? 'Zeitlimit erreicht.' : problem))
    } finally {
      report?.(usage)
    }
  })
}
