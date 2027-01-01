import { local } from '../shared/models'
import { discover, localChat } from './local'
import { processes, terminate } from './processes'
import { locateCli } from './cli-location'
import type { Provider, Status } from '../shared/api'
import { cliArgs, codexLocks, failureCause, missingOptions } from './cli-contract'
import { CliOutput } from './preview'

const win = process.platform === 'win32'

export function command(
  file: string,
  args: string[],
  cwd: string,
  input = '',
  signal?: AbortSignal,
  ms = 10000,
  onChunk?: (chunk: string) => void,
  capture = true,
) {
  return new Promise<{ out: string; err: string; code: number | null }>((resolve, reject) => {
    signal?.throwIfAborted()
    const env = { ...process.env }
    for (const key of Object.keys(env)) {
      if (/^(OPENAI_|ANTHROPIC_|CODEX_API_KEY|CLAUDE_CODE_USE_|ELECTRON_RUN_AS_NODE)/i.test(key))
        delete env[key]
    }
    const child = processes.spawn(file, args, {
      cwd,
      env,
      windowsHide: true,
      shell: false,
      detached: !win,
    })
    let received = 0,
      out = '',
      err = '',
      failure = ''
    function cancel(reason: string) {
      if (failure) return
      failure = reason
      terminate(child)
    }
    const abort = () => cancel('Abgebrochen.')
    const timeout = setTimeout(() => cancel('Zeitlimit des CLI-Aufrufs erreicht.'), ms)
    signal?.addEventListener('abort', abort, { once: true })
    child.stdout!.setEncoding('utf8').on('data', (data) => {
      if (failure) return
      received += data.length
      if (received > 2000000) return cancel('Ausgabelimit erreicht.')
      if (capture) out += data
      onChunk?.(data)
    })
    child.stderr!.setEncoding('utf8').on('data', (data) => {
      if (err.length < 16000) err += data.slice(0, 16000 - err.length)
    })
    child.on('error', () => {
      failure = 'CLI konnte nicht gestartet werden.'
    })
    child.on('close', (code) => {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', abort)
      if (failure) reject(Error(failure))
      else resolve({ out, err, code })
    })
    child.stdin!.on('error', () => {
      /* Exitcode und strukturierte Ausgabe entscheiden. */
    })
    child.stdin!.end(input)
  })
}

export function parse(p: Provider, out: string): string {
  const stream = new CliOutput(p)
  stream.push(out)
  return stream.finish()
}

import { cliCapabilities } from './cli-contract'
import { capabilities } from '../shared/capabilities'
export { modelArgs } from './cli-contract'

import { anthropic } from './anthropic'
import { openai } from './openai'
import type { Secrets } from './secrets'

export class Providers {
  compatible?: ReturnType<typeof import('./compatible').connection>
  compatibleStatus(): Status {
    const c = this.compatible
    return c
      ? { ready: true, label: c.label, version: c.model, models: [{ name: c.id, levels: [] }] }
      : { ready: false, label: 'Deaktiviert', version: '' }
  }
  anthropic?: Pick<Secrets, 'use'>
  api?: Pick<Secrets, 'use'>
  constructor(private cwd: string) {}
  async probe(p: Provider, signal?: AbortSignal): Promise<Status> {
    signal?.throwIfAborted()
    if (p === 'compatible') return this.compatibleStatus()
    if (p === 'anthropic')
      return {
        ready: !!this.anthropic,
        label: this.anthropic ? 'Freigegeben · Schlüssel ungeprüft' : 'Deaktiviert',
        version: '',
      }
    if (p === 'openai')
      return {
        ready: !!this.api,
        effortLevels: ['low', 'medium', 'high'],
        label: this.api ? 'Freigegeben · Schlüssel ungeprüft' : 'Deaktiviert',
        version: '',
      }
    if (local(p)) {
      try {
        const models = await discover(
          p,
          signal ? AbortSignal.any([signal, AbortSignal.timeout(6000)]) : undefined,
        )
        return {
          ready: !!models.length,
          label: models.length ? models.length + ' lokal' : 'Keine lokalen Modelle',
          version: '',
          models,
        }
      } catch {
        signal?.throwIfAborted()
        return { ready: false, version: '', label: 'Nicht erreichbar', models: [] }
      }
    }
    return (await this.probeCli(p, signal)).status
  }
  async probeCli(p: Provider, signal?: AbortSignal) {
    const file = await locateCli(p, this.cwd, signal)
    signal?.throwIfAborted()
    const status = await this.checkFile(p, file, signal)
    if (p !== 'codex' || !file || !status.ready) return { file, status, locks: undefined }
    const list = await command(file, ['features', 'list'], this.cwd, '', signal).catch(() => {
      signal?.throwIfAborted()
      return undefined
    })
    const locks = list?.code === 0 ? codexLocks(list.out) : undefined
    return {
      file,
      locks,
      status: locks ? status : { ...status, ready: false, label: 'Dateisperre nicht verfügbar' },
    }
  }
  private async checkFile(
    p: Provider,
    file: string | undefined,
    signal?: AbortSignal,
  ): Promise<Status> {
    let version = ''
    if (!file) return { version, ready: false, label: 'CLI fehlt' }
    try {
      const v = await command(file, ['--version'], this.cwd, '', signal)
      if (v.code !== 0) throw Error()
      version = v.out.match(/\d+\.\d+\.\d+/)?.[0] ?? ''
      const help = await command(
        file,
        p === 'codex' ? ['exec', '--help'] : ['--help'],
        this.cwd,
        '',
        signal,
      )
      if (help.code !== 0) throw Error()
      if (missingOptions(p, help.out).length)
        return { version, ready: false, label: 'CLI aktualisieren' }
      const options = cliCapabilities(help.out)
      const { code, out, err } = await command(
        file,
        p === 'codex' ? ['login', 'status'] : ['auth', 'status'],
        this.cwd,
        '',
        signal,
      )
      if (p === 'codex') {
        if (!code && /Logged in using ChatGPT/i.test(out + err))
          return { version, ...options, ready: true, label: 'ChatGPT' }
      } else {
        const status = JSON.parse(out)
        if (
          !code &&
          status.loggedIn &&
          status.authMethod === 'claude.ai' &&
          status.apiProvider === 'firstParty'
        )
          return { version, ...options, ready: true, label: 'Claude.ai' }
      }
      return { version, ready: false, label: code ? 'Anmeldung nötig' : 'Kontotyp prüfen' }
    } catch {
      signal?.throwIfAborted()
      return { version, ready: false, label: 'Prüfung fehlgeschlagen' }
    }
  }
  async invoke(
    p: Provider,
    prompt: string,
    signal: AbortSignal,
    publish: (text: string) => void,
    model?: string,
    report?: (u: import('../shared/tasks').Usage) => void,
    level?: import('../shared/models').Level,
  ) {
    processes.guard()
    if (p === 'compatible') {
      if (!this.compatible || level !== undefined)
        throw Error('Ziel oder Denkstufe nicht verfügbar.')
      return this.compatible.invoke(model ?? '', prompt, signal, publish, report)
    }
    if (p === 'anthropic') {
      if (!this.anthropic) throw Error('Anthropic API ist deaktiviert.')
      if (level !== undefined) throw Error('Denkstufe nicht unterstützt.')
      return anthropic(this.anthropic, prompt, signal, publish, model ?? '', report)
    }
    if (p === 'openai') {
      if (!this.api) throw Error('OpenAI API ist deaktiviert.')
      return openai(this.api, prompt, signal, publish, model ?? '', report, level)
    }
    if (local(p)) return localChat(p, model ?? '', prompt, signal, publish, report, level)
    const stream = new CliOutput(p, publish)
    const { file, status, locks } = await this.probeCli(p, signal)
    const name = p === 'codex' ? 'Codex' : 'Claude Code'
    if (!file || !status.ready) throw Error(name + ' ist nicht bereit: ' + status.label + '.')
    const features = capabilities(p, status, model)
    if (!features.available) throw Error('Diese CLI unterstützt keine Modellkennung.')
    if (level !== undefined && (typeof level !== 'string' || !features.levels.includes(level)))
      throw Error('Denkstufe nicht verfügbar.')
    const { code, err } = await command(
      file,
      cliArgs(p, model, level, locks),
      this.cwd,
      prompt,
      signal,
      180000,
      (chunk) => stream.push(chunk),
      false,
    ).finally(() => report?.(stream.usage()))
    if (code !== 0) {
      stream.usage()
      throw Error(
        name +
          ' beendet (Exit ' +
          code +
          '). ' +
          (failureCause(stream.problem, err) ??
            'Ursache unbekannt. Netzwerk, CLI-Version und Kontingent prüfen.'),
      )
    }
    return stream.finish()
  }
}
