import { createHash } from 'node:crypto'
import { request as http } from 'node:http'
import { request as https } from 'node:https'
import { runGemini, result } from './gemini'
import { geminiBase, compatibleSettings, openRouterBase, routingNotice } from '../shared/compatible'
import { processes } from './processes'
import type { Usage } from '../shared/tasks'

export function endpoint(raw: unknown) {
  const config = compatibleSettings.parse(raw)
  if (!config) throw Error('Keine Verbindung.')
  const base = config.base.replace(/\/$/, '')
  const gemini = base === geminiBase
  if (gemini && (!config.key || !/^gemini-[a-zA-Z0-9._-]+$/.test(config.model)))
    throw Error('Gemini-Modell-ID und eigener API-Schlüssel erforderlich.')
  const url = new URL(base)
  const local = url.hostname === '127.0.0.1'
  if (
    !gemini &&
    (url.href !== base ||
      url.port === '0' ||
      (local
        ? config.key || !url.port
        : url.protocol !== 'https:' ||
          !/\.[a-z]{2,}$/.test(url.hostname) ||
          url.hostname.endsWith('.localhost')))
  )
    throw Error('Lokal 127.0.0.1 mit Port ohne Schlüssel, extern HTTPS mit Domain verwenden.')
  const router = url.hostname === 'openrouter.ai'
  if (router && (base !== openRouterBase || !config.key || !config.model.includes('/')))
    throw Error(
      'OpenRouter benötigt https://openrouter.ai/api/v1, Anbieter/Modell und einen eigenen Schlüssel.',
    )
  const id =
    'compat:' +
    createHash('sha256')
      .update(JSON.stringify([base, config.model]))
      .digest('hex')
      .slice(0, 32)
  return {
    ...config,
    base,
    local,
    id,
    gemini,
    notice: gemini
      ? 'Google Gemini API CLI 0.8.0 · Nur Text, eigener API-Schlüssel, kein CLI-Login'
      : router
        ? routingNotice
        : null,
  }
}
export function connection(raw: unknown, key = '') {
  const e = endpoint(raw)
  if (e.key !== !!key || (key && !/^[A-Za-z0-9._~+\/=-]{8,512}$/.test(key)))
    throw Error('Separaten API-Schlüssel prüfen.')
  return {
    id: e.id,
    model: e.model,
    label: e.gemini
      ? 'Google · Gemini API CLI'
      : (e.local ? 'Loopback' : 'Extern') + ' · ' + e.base,
    async invoke(
      id: string,
      prompt: string,
      signal: AbortSignal,
      publish: (s: string) => void,
      report?: (u: Usage) => void,
    ) {
      if (id !== e.id) throw Error('Ziel oder Modell geändert. Profil erneut zuordnen.')
      processes.guard()
      signal.throwIfAborted()
      const timeout = AbortSignal.timeout(180000)
      const stop = AbortSignal.any([signal, timeout])
      let usage: Usage = {}
      let problem = 'Verbindung oder Antwort ungültig.'
      try {
        if (e.gemini) {
          problem = 'Gemini API CLI prüfen. Version 0.8.0, Modell und Schlüssel erforderlich.'
          const answer = result(await runGemini(e.model, prompt, key, stop), key)
          stop.throwIfAborted()
          usage = { tokens: answer.tokens }
          publish(answer.text)
          return answer.text
        }
        const data = await new Promise<string>((resolve, reject) => {
          const send = e.base.startsWith('https:') ? https : http
          const req = send(
            e.base + '/chat/completions',
            {
              method: 'POST',
              agent: false,
              rejectUnauthorized: true,
              signal: stop,
              headers: {
                'Content-Type': 'application/json',
                ...(key ? { Authorization: 'Bearer ' + key } : {}),
              },
            },
            async (res) => {
              try {
                if (
                  res.statusCode !== 200 ||
                  !res.headers['content-type']?.startsWith('application/json')
                ) {
                  if (res.statusCode === 429) problem = 'Kontingent oder Rate überschritten.'
                  if (res.statusCode === 401 || res.statusCode === 403)
                    problem = 'Zugang abgelehnt.'
                  throw Error()
                }
                const parts: Buffer[] = []
                let size = 0
                for await (const part of res) {
                  if ((size += part.length) > 4000000) throw Error()
                  parts.push(part)
                }
                resolve(Buffer.concat(parts).toString())
              } catch {
                res.destroy()
                reject(Error())
              }
            },
          )
          req.on('error', reject)
          req.end(
            JSON.stringify({
              model: e.model,
              messages: [{ role: 'user', content: prompt }],
              stream: false,
            }),
          )
        })
        stop.throwIfAborted()
        const json = JSON.parse(data)
        const tokens = json.usage?.total_tokens
        if (Number.isSafeInteger(tokens) && tokens >= 0) usage = { tokens }
        const choice = json.choices?.[0],
          text = choice?.message?.content
        if (
          json.error ||
          choice?.finish_reason !== 'stop' ||
          choice.message?.tool_calls ||
          choice.message?.function_call ||
          typeof text !== 'string' ||
          !text.trim() ||
          text.length > 1000000 ||
          (key && text.includes(key))
        ) {
          problem = 'Keine vollständige Textantwort.'
          throw Error()
        }
        publish(text)
        return text
      } catch {
        signal.throwIfAborted()
        throw Error('Kompatible API: ' + (timeout.aborted ? 'Zeitlimit erreicht.' : problem))
      } finally {
        report?.(usage)
      }
    },
  }
}
