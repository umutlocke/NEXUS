import { local } from '../shared/models'
import { discover, localChat } from './local'
import { spawn, execFile } from 'node:child_process'
import { join, delimiter, isAbsolute } from 'node:path'
import { homedir } from 'node:os'
import { existsSync } from 'node:fs'
import type { Provider, Status } from '../shared/api'
import { modelId } from '../shared/api'
import { Preview } from './preview'

const win = process.platform === 'win32'
function locate(p: Provider) {
  const override = process.env['NEXUS_' + p.toUpperCase()]
  if (override && isAbsolute(override)) return override
  const dirs = [
    join(homedir(), '.local', 'bin'),
    ...(process.env.PATH ?? '').split(delimiter),
    ...(win ? [] : ['/opt/homebrew/bin', '/usr/local/bin']),
  ]
  return dirs
    .filter((d) => isAbsolute(d))
    .map((d) => join(d, win ? p + '.exe' : p))
    .find((f) => existsSync(f))
}

function terminate(child: ReturnType<typeof spawn>) {
  if (!child.pid) return
  if (win) {
    execFile(
      join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'taskkill.exe'),
      ['/PID', String(child.pid), '/T', '/F'],
      { windowsHide: true, timeout: 4000 },
      (e) => {
        if (e) child.kill()
      },
    )
  } else {
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch {
      child.kill()
    }
  }
}

export function command(
  file: string,
  args: string[],
  cwd: string,
  input = '',
  signal?: AbortSignal,
  ms = 10000,
  onChunk?: (chunk: string) => void,
) {
  return new Promise<{ out: string; err: string; code: number | null }>((resolve, reject) => {
    signal?.throwIfAborted()
    const env = { ...process.env }
    for (const key of Object.keys(env)) {
      if (/^(OPENAI_|ANTHROPIC_|CODEX_API_KEY|CLAUDE_CODE_USE_|ELECTRON_RUN_AS_NODE)/i.test(key))
        delete env[key]
    }
    const child = spawn(file, args, { cwd, env, windowsHide: true, shell: false, detached: !win })
    let out = '',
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
    child.stdout.setEncoding('utf8').on('data', (data) => {
      if (!failure) out += data
      if (out.length > 2000000) cancel('Ausgabelimit erreicht.')
      if (!failure) onChunk?.(data)
    })
    child.stderr.setEncoding('utf8').on('data', (data) => {
      if (err.length < 16000) err += data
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
    child.stdin.on('error', () => {
      /* Exitcode und strukturierte Ausgabe entscheiden. */
    })
    child.stdin.end(input)
  })
}

export function parse(p: Provider, out: string): string {
  try {
    if (p === 'claude') {
      const json = out
        .trim()
        .split(/\r?\n/)
        .map((line) => JSON.parse(line))
        .findLast((row) => row?.type === 'result')
      if (
        json.type === 'result' &&
        json.subtype === 'success' &&
        !json.is_error &&
        typeof json.result === 'string'
      )
        return json.result
    } else {
      let answer: string | undefined
      for (const line of out.trim().split(/\r?\n/)) {
        const event = JSON.parse(line)
        if (event.type === 'turn.failed') break
        if (event.type === 'item.completed' && event.item?.type === 'agent_message')
          answer = event.item.text
        if (event.type === 'turn.completed' && typeof answer === 'string') return answer
      }
    }
  } catch {
    /* Kein Rohprotokoll in die Historie übernehmen. */
  }
  throw Error('Keine vollständige Textantwort. CLI-Version und Anmeldung prüfen.')
}

export function modelArgs(model = '') {
  const value = modelId.parse(model)
  return value ? ['--model', value] : []
}

import { usage } from './meter'
export class Providers {
  constructor(private cwd: string) {}
  async probe(p: Provider, signal?: AbortSignal): Promise<Status> {
    signal?.throwIfAborted()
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
    const file = locate(p)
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
      ).catch(() => undefined)
      const effort = !!help && help.code === 0 && /--effort\s/.test(help.out)
      const { code, out, err } = await command(
        file,
        p === 'codex' ? ['login', 'status'] : ['auth', 'status'],
        this.cwd,
        '',
        signal,
      )
      if (p === 'codex') {
        if (!code && /Logged in using ChatGPT/i.test(out + err))
          return { version, effort, ready: true, label: 'ChatGPT' }
      } else {
        const status = JSON.parse(out)
        if (
          !code &&
          status.loggedIn &&
          status.authMethod === 'claude.ai' &&
          status.apiProvider === 'firstParty'
        )
          return { version, effort, ready: true, label: 'Claude.ai' }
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
    if (local(p)) return localChat(p, model ?? '', prompt, signal, publish, report, level)
    const preview = new Preview(p, publish)
    const file = locate(p)
    const status = await this.probe(p, signal)
    if (
      level !== undefined &&
      (!status.effort || typeof level !== 'string' || !['low', 'medium', 'high'].includes(level))
    )
      throw Error('Denkstufe nicht verfügbar.')
    if (!file || !status.ready) throw Error('Anmeldung nicht mehr verfügbar.')
    const args =
      p === 'codex'
        ? [
            'exec',
            ...modelArgs(model),
            '--json',
            '--ephemeral',
            '--ignore-user-config',
            '--sandbox',
            'read-only',
            '--web-search',
            'disabled',
            '--no-subagents',
            '--skip-git-repo-check',
            '-',
          ]
        : [
            '-p',
            ...modelArgs(model),
            '--output-format',
            'stream-json',
            '--verbose',
            '--include-partial-messages',
            '--safe-mode',
            '--strict-mcp-config',
            '--tools',
            '',
            '--permission-mode',
            'dontAsk',
            '--no-session-persistence',
          ]
    if (typeof level === 'string') args.splice(1, 0, '--effort', level)
    const { code, out } = await command(file, args, this.cwd, prompt, signal, 180000, (chunk) =>
      preview.push(chunk),
    )
    if (code !== 0)
      throw Error(p + ' beendet (Exit ' + code + '). Netzwerk, CLI-Version und Kontingent prüfen.')
    report?.(usage(p, out))
    return parse(p, out)
  }
}
