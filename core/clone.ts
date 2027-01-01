import { execFile, type ChildProcess } from 'node:child_process'
import { processes } from './processes'
import { gitProgram } from './git-program'
import { lstatSync, readdirSync, realpathSync } from 'node:fs'
import { isAbsolute, parse, resolve } from 'node:path'
import type { CloneRequest, Project } from '../shared/project'
import type { Projects } from './projects'

const maxLength = 2048
const control = /[\x00-\x1f\x7f]/
const maxError = 8192
const defaultTimeout = 300000

export type CloneSource = { kind: 'https' | 'ssh' | 'local'; address: string }
export type BoundTarget = { path: string; identity: string }

/** Zugelassen sind HTTPS, SSH (auch git@host:pfad) und absolute lokale Pfade ohne Zugangsdaten. */
export function cloneSource(input: string): CloneSource {
  if (!input || input.length > maxLength || control.test(input))
    throw Error('Repository-Adresse ungültig.')
  if (input.startsWith('-')) throw Error('Repository-Adresse ungültig.')
  const scp =
    /^[A-Za-z0-9][A-Za-z0-9._-]*@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?:([A-Za-z0-9._~][A-Za-z0-9._~+/-]*)$/.exec(
      input,
    )
  if (scp) {
    if (scp[1].split('/').some((part) => part === '..')) throw Error('Repository-Adresse ungültig.')
    return { kind: 'ssh', address: input }
  }
  if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(input)) {
    let url: URL
    try {
      url = new URL(input)
    } catch {
      throw Error('Repository-Adresse ungültig.')
    }
    if (url.protocol !== 'https:' && url.protocol !== 'ssh:')
      throw Error('Nur HTTPS-, SSH- oder lokale Repository-Adressen sind zugelassen.')
    if (url.search || url.hash)
      throw Error('Repository-Adresse darf keine Abfrage- oder Anhangdaten enthalten.')
    if (url.password || (url.protocol === 'https:' && url.username))
      throw Error('Keine Zugangsdaten in der Adresse. Anmeldung über das System.')
    if (!url.hostname || url.pathname.length <= 1 || url.pathname === '/')
      throw Error('Repository-Adresse ungültig.')
    return { kind: url.protocol === 'https:' ? 'https' : 'ssh', address: input }
  }
  if (isAbsolute(input)) {
    const resolved = resolve(input)
    if (parse(resolved).root === resolved) throw Error('Lokalen Repository-Ordner wählen.')
    return { kind: 'local', address: resolved }
  }
  throw Error('Nur HTTPS-, SSH- oder lokale Repository-Adressen sind zugelassen.')
}

function targetPath(input: string) {
  if (!input || input.length > maxLength || control.test(input)) throw Error('Zielordner ungültig.')
  if (!isAbsolute(input)) throw Error('Zielordner ungültig.')
  const resolved = resolve(input)
  if (parse(resolved).root === resolved || resolved.startsWith('\\\\'))
    throw Error('Lokalen Zielordner wählen.')
  return resolved
}
function targetIdentity(path: string) {
  const entry = lstatSync(path, { bigint: true })
  return entry.dev + '-' + entry.ino
}
/** Bindet einen über die native Auswahl erhaltenen Ordner an Pfad und Identität. */
export function bindCloneTarget(input: string): BoundTarget {
  const resolved = targetPath(input)
  const entry = lstatSync(resolved, { throwIfNoEntry: false })
  if (!entry) throw Error('Zielordner fehlt. Leeren Ordner wählen.')
  if (entry.isSymbolicLink() || !entry.isDirectory())
    throw Error('Zielordner muss ein leerer Ordner sein.')
  const real = realpathSync.native(resolved)
  return { path: real, identity: targetIdentity(real) }
}
/** Nur ein vorhandener, leerer Ordner ohne Verknüpfung darf Ziel sein. */
function cloneTarget(input: string, expected?: BoundTarget) {
  const resolved = targetPath(input)
  const entry = lstatSync(resolved, { throwIfNoEntry: false })
  if (!entry) throw Error('Zielordner fehlt. Leeren Ordner wählen.')
  if (entry.isSymbolicLink() || !entry.isDirectory())
    throw Error('Zielordner muss ein leerer Ordner sein.')
  const real = realpathSync.native(resolved)
  if (expected && (real !== expected.path || targetIdentity(real) !== expected.identity))
    throw Error('Zielordner wurde ausgewechselt. Zielordner erneut wählen.')
  if (readdirSync(real).length) throw Error('Zielordner ist nicht leer.')
  return real
}

function failure(stderr: Buffer, kind: CloneSource['kind']) {
  const text = new TextDecoder('utf-8').decode(stderr)
  if (
    /could not read (?:username|password)|authentication failed|permission denied \(publickey\)|terminal prompts disabled|access denied|invalid username or password/i.test(
      text,
    )
  )
    return Error('Anmeldung fehlgeschlagen. Zugang im System prüfen.')
  if (/host key verification failed/i.test(text))
    return Error('SSH-Host nicht bestätigt. Verbindung im System prüfen.')
  if (kind === 'local' && /does not exist|does not appear to be a git repository/i.test(text))
    return Error('Quelle ist kein Git-Repository.')
  if (/not found|does not exist|does not appear to be a git repository/i.test(text))
    return Error('Repository nicht gefunden. Adresse prüfen.')
  if (/already exists and is not an empty directory|not an empty directory/i.test(text))
    return Error('Zielordner ist nicht leer.')
  if (/dubious ownership|safe\.directory/i.test(text))
    return Error('Git verweigert die Quelle. Besitzer prüfen.')
  if (
    /could not resolve host|unable to access|connection refused|network is unreachable/i.test(text)
  )
    return Error('Quelle nicht erreichbar. Verbindung und Adresse prüfen.')
  return Error('Klonen fehlgeschlagen. Quelle und Ziel prüfen.')
}

type Options = {
  executable?: string
  env?: NodeJS.ProcessEnv
  timeout?: number
  /** Zusätzliche Startargumente vor den Git-Argumenten, nur für Tests. */
  prefix?: string[]
}

export class Clones {
  private current?: ChildProcess
  private cancelling = false
  constructor(
    private projects: Projects,
    private options: Options = {},
  ) {}
  get active() {
    return this.current !== undefined
  }
  cancel() {
    const child = this.current
    if (!child || child.exitCode !== null || child.signalCode !== null) return
    this.cancelling = true
    this.kill(child)
  }
  private kill(child: ChildProcess) {
    if (child.pid === undefined) return
    if (process.platform === 'win32') {
      try {
        execFile(
          'taskkill',
          ['/pid', String(child.pid), '/T', '/F'],
          { windowsHide: true },
          () => {},
        )
      } catch {}
    } else {
      try {
        process.kill(-child.pid, 'SIGTERM')
      } catch {}
    }
  }
  run(input: CloneRequest, expected?: BoundTarget): Promise<Project[]> {
    if (this.current) return Promise.reject(Error('Es läuft bereits ein Klon.'))
    let source: CloneSource
    let target: string
    let executable: string
    try {
      executable = this.options.executable ?? gitProgram(this.options.env)
      source = cloneSource(input.source)
      target = cloneTarget(input.target, expected)
    } catch (error) {
      return Promise.reject(error)
    }
    const args = [
      '-c',
      'protocol.allow=never',
      '-c',
      'protocol.https.allow=always',
      '-c',
      'protocol.ssh.allow=always',
      '-c',
      'protocol.file.allow=always',
      '-c',
      'submodule.recurse=false',
      '-c',
      'core.autocrlf=false',
      '-c',
      'core.eol=native',
      'clone',
      '--no-recurse-submodules',
      '--',
      source.address,
      target,
    ]
    const base = this.options.env ?? process.env
    const env: NodeJS.ProcessEnv = {
      ...base,
      PATH: base.PATH ?? process.env.PATH ?? '',
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
      NoDefaultCurrentDirectoryInExePath: '1',
      ...(process.platform === 'win32'
        ? { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec }
        : {}),
    }
    return new Promise<Project[]>((resolveRun, rejectRun) => {
      const child = processes.spawn(
        executable,
        [...(this.options.prefix ?? []), ...args],
        {
          env,
          shell: false,
          windowsHide: true,
          stdio: ['ignore', 'ignore', 'pipe'],
          detached: process.platform !== 'win32',
        },
        () => this.cancel(),
      )
      this.current = child
      this.cancelling = false
      const errors: Buffer[] = []
      let errorSize = 0
      let timedOut = false
      let settled = false
      const timer = setTimeout(() => {
        timedOut = true
        this.kill(child)
      }, this.options.timeout ?? defaultTimeout)
      child.stderr?.on('data', (chunk: Buffer) => {
        if (errorSize >= maxError) return
        const part = chunk.subarray(0, maxError - errorSize)
        errors.push(part)
        errorSize += part.length
      })
      const finish = (action: () => void) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (this.current === child) this.current = undefined
        action()
      }
      child.on('error', (error: NodeJS.ErrnoException) => {
        finish(() => {
          if (error.code === 'ENOENT')
            rejectRun(Error('Git wurde nicht gefunden. Installation prüfen.'))
          else rejectRun(Error('Klonen nicht möglich.'))
        })
      })
      child.on('close', (code) => {
        finish(() => {
          if (this.cancelling) return rejectRun(Error('Klonen abgebrochen.'))
          if (timedOut) return rejectRun(Error('Klonen dauert zu lange.'))
          if (code === 0) {
            try {
              resolveRun(this.projects.add(target))
            } catch (error) {
              rejectRun(error)
            }
            return
          }
          rejectRun(failure(Buffer.concat(errors), source.kind))
        })
      })
    })
  }
}
