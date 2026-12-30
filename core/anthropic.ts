import type { Secrets } from './secrets'
import { processes } from './processes'
import type { Usage } from '../shared/tasks'
import { anthropicModels } from '../shared/anthropic'

export async function anthropic(
  secrets: Pick<Secrets, 'use'>,
  prompt: string,
  signal: AbortSignal,
  publish: (s: string) => void,
  model: string,
  report?: (u: Usage) => void,
) {
  if (!anthropicModels.includes(model)) throw Error('Anthropic API: Modell nicht unterstützt.')
  signal.throwIfAborted()
  return secrets.use('anthropic', async (key) => {
    const timeout = AbortSignal.timeout(180000)
    const stop = AbortSignal.any([signal, timeout])
    processes.guard()
    stop.throwIfAborted()
    let usage: Usage = {},
      finished = false
    let problem = 'Verbindung unterbrochen oder Antwort ungültig.'
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        redirect: 'error',
        signal: stop,
        headers: {
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          messages: [{ role: 'user', content: prompt }],
          model,
          stream: true,
          max_tokens: 4096,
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
      let started = false,
        block = false,
        reason = '',
        input: number | undefined,
        last = -1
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

            switch (event.type) {
              case 'error':
                throw Error()
              case 'message_start': {
                if (started) throw Error()
                started = true
                const u = event.message?.usage
                const parts = [
                  u?.input_tokens,
                  u?.cache_creation_input_tokens ?? 0,
                  u?.cache_read_input_tokens ?? 0,
                ]
                if (parts.every((n) => Number.isSafeInteger(n) && n >= 0))
                  input = parts.reduce((a, b) => a + b, 0)
                break
              }
              case 'content_block_start':
                if (
                  !started ||
                  block ||
                  reason ||
                  event.content_block?.type !== 'text' ||
                  event.index !== last + 1
                )
                  throw Error()
                last = event.index
                block = true
                break
              case 'content_block_delta': {
                const t = event.delta?.text
                if (
                  !block ||
                  event.index !== last ||
                  event.delta?.type !== 'text_delta' ||
                  typeof t !== 'string' ||
                  output.length + t.length > 1000000 ||
                  (output.slice(-key.length) + t).includes(key)
                )
                  throw Error()
                output += t
                publish(output)
                break
              }
              case 'content_block_stop':
                if (!block || event.index !== last) throw Error()
                block = false
                break
              case 'message_delta': {
                if (!started || block) throw Error()
                reason = event.delta?.stop_reason ?? reason
                const n = event.usage?.output_tokens
                // Output counters are cumulative. A stream without message_stop has unknown final usage.
                usage =
                  input !== undefined &&
                  Number.isSafeInteger(n) &&
                  n >= 0 &&
                  Number.isSafeInteger(input + n)
                    ? { tokens: input + n }
                    : {}
                break
              }
              case 'message_stop':
                finished = true
                if (!started || block || !output.trim() || reason !== 'end_turn') {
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
      throw Error('Anthropic API: ' + (timeout.aborted ? 'Zeitlimit erreicht.' : problem))
    } finally {
      report?.(finished ? usage : {})
    }
  })
}
