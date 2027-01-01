import { execFile, spawn } from 'node:child_process'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import type { GitStatus } from '../shared/project'
import type { WorktreeDiffFile } from '../shared/worktrees'
import { parseStatus } from './git'
import { gitProgram, repositoryConfig } from './git-program'
import { processes } from './processes'
import type { Projects } from './projects'

const maxOutput = 8 * 1024 * 1024
const maxDiff = 512 * 1024
const timeout = 10000
const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'
const decoder = new TextDecoder('utf-8')

/** Ein von NEXUS angelegter Worktree, dessen Verknüpfung vor jeder Nutzung erneut geprüft wird. */
export type WorktreeLink = {
  project: string
  root: string
  gitdir: string
  commonDir: string
}
export type BranchDiff = { text: string; truncated: boolean; files: WorktreeDiffFile[] }
type Result = { out: Buffer; truncated: boolean; code: number }

/** Wertet `git diff --numstat -z` aus; Binärdateien behalten null als Zähler. */
export function parseNumstat(output: Buffer): WorktreeDiffFile[] {
  const tokens = decoder.decode(output).split('\0')
  if (tokens.at(-1) === '') tokens.pop()
  const files: WorktreeDiffFile[] = []
  for (let i = 0; i < tokens.length; i++) {
    const match = /^(\d+|-)\t(\d+|-)\t(.*)$/s.exec(tokens[i])
    if (!match) throw Error('Git-Ausgabe unverständlich.')
    let path = match[3]
    if (path === '') {
      const original = tokens[++i]
      const next = tokens[++i]
      if (original === undefined || next === undefined) throw Error('Git-Ausgabe unverständlich.')
      path = next
    }
    const binary = match[1] === '-' || match[2] === '-'
    files.push({
      path,
      insertions: binary ? null : Number(match[1]),
      deletions: binary ? null : Number(match[2]),
      binary,
    })
  }
  return files
}

/**
 * Eigene, klein gehaltene Git-Ausführung nur für Worktree-Aktionen. Die M06-Sperre der
 * Git-Klasse bleibt unverändert; hier wird jeder Worktree-Zugriff zusätzlich an die gespeicherte,
 * beidseitig geprüfte Verknüpfung gebunden. Fremde Worktrees werden nie geöffnet.
 */
export class WorktreeGit {
  private filters = new Map<string, string[]>()

  constructor(
    private projects: Projects,
    private options: { executable?: string; env?: NodeJS.ProcessEnv; prefix?: string[] } = {},
  ) {}

  /** `needs` prüft die Konfiguration zusätzlich für eine folgende Schreibaktion. */
  async projectStatus(root: string, ...needs: ('writes' | 'network')[]): Promise<GitStatus> {
    return this.status(root, null, ...needs)
  }

  async worktreeStatus(link: WorktreeLink): Promise<GitStatus> {
    return this.status(link.root, link)
  }

  private async status(
    root: string,
    link: WorktreeLink | null,
    ...needs: ('writes' | 'network')[]
  ): Promise<GitStatus> {
    await this.inspect(root, link, ...needs)
    const { out, truncated } = await this.run(root, this.statusArgs(root), maxOutput, 'Git-Status')
    if (truncated) throw Error('Git-Status ist zu groß.')
    return parseStatus(decoder.decode(out))
  }

  /** Ignorierte Dateien und Ordner, die beim Entfernen verloren gehen. */
  async ignored(link: WorktreeLink): Promise<string[]> {
    await this.inspect(link.root, link)
    const { out, truncated } = await this.run(
      link.root,
      [
        ...this.base(link.root),
        'status',
        '--porcelain',
        '--ignored=matching',
        '--untracked-files=normal',
        '--ignore-submodules=dirty',
        '-z',
      ],
      maxOutput,
      'Ignorierte Dateien',
    )
    if (truncated) throw Error('Zu viele ignorierte Dateien. Arbeitsordner von Hand prüfen.')
    return decoder
      .decode(out)
      .split('\0')
      .filter((entry) => entry.startsWith('!! '))
      .map((entry) => entry.slice(3))
  }

  /** Prüft Repository und Konfiguration vor einer Schreibaktion im Projektstamm. */
  async checkpoint(root: string, ...needs: ('writes' | 'network')[]) {
    await this.inspect(root, null, ...needs)
  }

  /** Legt einen Worktree mit eigenem Branch an und liefert die geprüfte Verknüpfung zurück. */
  async add(
    root: string,
    branch: string,
    target: string,
  ): Promise<{ gitdir: string; commonDir: string; base: string }> {
    const status = await this.status(root, null, 'writes')
    if (!status.commit) throw Error('Zuerst einen Commit anlegen, dann Worktree erstellen.')
    processes.guard()
    await this.run(
      root,
      [
        ...this.base(root),
        '-c',
        'commit.gpgsign=false',
        '-c',
        'maintenance.auto=false',
        'worktree',
        'add',
        '--no-track',
        '-b',
        branch,
        target,
        'HEAD',
      ],
      maxOutput,
      'Worktree anlegen',
      'Worktree konnte nicht angelegt werden. Stand bleibt erhalten.',
    )
    try {
      const marker = lstatSync(join(target, '.git'), { throwIfNoEntry: false })
      if (!marker || marker.isSymbolicLink() || !marker.isFile() || marker.size > 8192)
        throw Error('ungültig')
      const match = /^gitdir: ([^\r\n]{1,4096})\r?\n?$/.exec(
        readFileSync(join(target, '.git'), 'utf8'),
      )
      if (!match) throw Error('ungültig')
      const gitdir = resolve(target, match[1])
      const dir = (path: string) => {
        const stat = lstatSync(path)
        if (stat.isSymbolicLink() || !stat.isDirectory() || realpathSync.native(path) !== path)
          throw Error('ungültig')
      }
      dir(gitdir)
      const commonDir = resolve(gitdir, readFileSync(join(gitdir, 'commondir'), 'utf8').trim())
      dir(commonDir)
      if (!commonDir.startsWith(root + sep)) throw Error('außerhalb')
      const worktreesDir = join(commonDir, 'worktrees') + sep
      if (
        !gitdir.startsWith(worktreesDir) ||
        gitdir.length === worktreesDir.length ||
        gitdir.slice(worktreesDir.length).includes(sep)
      )
        throw Error('ungültig')
      if (
        resolve(gitdir, readFileSync(join(gitdir, 'gitdir'), 'utf8').trim()) !==
        join(target, '.git')
      )
        throw Error('ungültig')
      if (resolve(gitdir, readFileSync(join(gitdir, 'commondir'), 'utf8').trim()) !== commonDir)
        throw Error('ungültig')
      const nested = lstatSync(join(commonDir, 'commondir'), { throwIfNoEntry: false })
      if (nested) {
        if (nested.isSymbolicLink() || !nested.isFile() || nested.size > 8192)
          throw Error('ungültig')
        const beyond = resolve(commonDir, readFileSync(join(commonDir, 'commondir'), 'utf8').trim())
        if (!beyond.startsWith(root + sep) || realpathSync.native(beyond) !== beyond)
          throw Error('ungültig')
      }
      return { gitdir, commonDir, base: status.commit }
    } catch {
      throw Error('Worktree-Verknüpfung ist ungültig oder wurde verändert.')
    }
  }

  /** Entfernt nur einen zuvor geprüften eigenen Worktree. */
  async remove(projectRoot: string, link: WorktreeLink) {
    await this.inspect(projectRoot, null, 'writes')
    if (this.projects.root(link.project) !== projectRoot)
      throw Error('Worktree gehört nicht zum Projekt.')
    this.requireWorktree(link)
    processes.guard()
    await this.run(
      projectRoot,
      [...this.base(projectRoot), 'worktree', 'remove', '--', link.root],
      maxOutput,
      'Worktree entfernen',
      'Worktree konnte nicht entfernt werden. Stand bleibt erhalten.',
    )
  }

  /** Zeigt den Patch des Quell-Branches gegenüber dem gemeinsamen Vorfahren des Ziels. */
  async diff(root: string, targetCommit: string, sourceCommit: string): Promise<BranchDiff> {
    await this.inspect(root, null)
    const patch = await this.run(
      root,
      [
        ...this.base(root),
        'diff',
        '--no-ext-diff',
        '--no-textconv',
        '--no-color',
        '--unified=3',
        '--submodule=short',
        '--ignore-submodules=dirty',
        `${targetCommit}...${sourceCommit}`,
      ],
      maxDiff,
      'Vergleich',
    )
    let text = decoder.decode(patch.out)
    if (patch.truncated) text = text.slice(0, text.lastIndexOf('\n') + 1)
    const stats = await this.run(
      root,
      [
        ...this.base(root),
        'diff',
        '--no-ext-diff',
        '--no-textconv',
        '--no-renames',
        '--numstat',
        '-z',
        `${targetCommit}...${sourceCommit}`,
      ],
      maxOutput,
      'Vergleich',
    )
    if (stats.truncated) throw Error('Vergleich zu groß.')
    return { text, truncated: patch.truncated, files: parseNumstat(stats.out) }
  }

  /** Prüft eine Zusammenführung nur im Objektspeicher, ohne Arbeitsbaum oder Index zu ändern. */
  async mergeTree(
    root: string,
    targetCommit: string,
    sourceCommit: string,
  ): Promise<{ tree: string; conflicts: string[] }> {
    await this.inspect(root, null)
    const result = await this.run(
      root,
      [
        ...this.base(root),
        'merge-tree',
        '--write-tree',
        '--name-only',
        '--no-messages',
        targetCommit,
        sourceCommit,
      ],
      maxOutput,
      'Konfliktprüfung',
      'Konfliktprüfung nicht möglich. Git-Version prüfen.',
      [0, 1],
    )
    if (result.truncated) throw Error('Konfliktprüfung nicht möglich.')
    const lines = decoder.decode(result.out).split(/\r?\n/)
    const tree = lines[0]?.trim() ?? ''
    if (!/^[0-9a-f]{40,64}$/.test(tree)) throw Error('Konfliktprüfung nicht möglich.')
    const conflicts = lines
      .slice(1)
      .map((line) => line.trim())
      .filter(Boolean)
    if (result.code === 0) return { tree, conflicts: [] }
    return { tree, conflicts: conflicts.length ? conflicts : ['unbekannte Datei'] }
  }

  /** Führt nur einen zuvor konfliktfrei geprüften Merge aus; bei Fehler wird er zurückgenommen. */
  async merge(
    link: WorktreeLink | null,
    projectRoot: string,
    sourceCommit: string,
    message: string,
  ): Promise<{ commit: string; tree: string }> {
    const root = link ? link.root : projectRoot
    await this.inspect(root, link, 'writes')
    const { name, email } = await this.identity(root)
    processes.guard()
    try {
      await this.run(
        root,
        [
          ...this.base(root),
          '-c',
          'commit.gpgsign=false',
          '-c',
          'maintenance.auto=false',
          '-c',
          'merge.autoStash=false',
          '-c',
          'user.name=' + name,
          '-c',
          'user.email=' + email,
          'merge',
          '--no-ff',
          '--no-edit',
          '-m',
          message,
          sourceCommit,
        ],
        maxOutput,
        'Übernahme',
        'Übernahme nicht möglich. Stand bleibt erhalten.',
      )
    } catch (error) {
      try {
        await this.run(
          root,
          [...this.base(root), 'merge', '--abort'],
          4096,
          'Übernahme',
          'Übernahme nicht möglich. Stand bleibt erhalten.',
        )
      } catch {}
      throw error
    }
    const { out, truncated } = await this.run(
      root,
      [...this.base(root), 'rev-parse', 'HEAD^{commit}', 'HEAD^{tree}'],
      4096,
      'Übernahme',
      'Übernahme nicht bestätigt.',
    )
    const ids = decoder.decode(out).trim().split(/\r?\n/)
    if (truncated || ids.length !== 2 || !ids.every((id) => /^[0-9a-f]{40,64}$/.test(id)))
      throw Error('Übernahme nicht bestätigt.')
    return { commit: ids[0], tree: ids[1] }
  }

  private async inspect(
    root: string,
    link: WorktreeLink | null,
    ...needs: ('writes' | 'network')[]
  ) {
    if (link) {
      if (link.root !== root) throw Error('Worktree-Verknüpfung ist ungültig oder wurde verändert.')
      this.requireWorktree(link)
    } else {
      this.requireRepository(root)
    }
    const { out, truncated } = await this.run(
      root,
      ['-C', root, 'config', '--list', '--show-scope', '-z'],
      1024 * 1024,
      'Git-Konfiguration',
    )
    if (truncated) throw Error('Git-Konfiguration des Projekts ist zu groß.')
    const config = repositoryConfig(decoder.decode(out))
    this.filters.set(
      root,
      config.filters.flatMap((name) => [
        ...['clean', 'smudge', 'process'].flatMap((key) => ['-c', `filter.${name}.${key}=`]),
        '-c',
        `filter.${name}.required=false`,
      ]),
    )
    if (needs.some((need) => !config[need]))
      throw Error(
        'Die Git-Konfiguration dieses Projekts legt eigene Programme oder Verbindungseinstellungen fest. NEXUS führt sie nicht aus. Diese Aktion im eigenen Terminal ausführen.',
      )
  }

  /** Eigenes Repository im Projektstamm; eine .git-Datei muss im Projekt bleiben. */
  private requireRepository(root: string) {
    const marker = lstatSync(join(root, '.git'), { throwIfNoEntry: false })
    if (!marker || marker.isSymbolicLink()) throw Error('Kein Git-Repository in diesem Projekt.')
    if (marker.isDirectory()) {
      this.requireOwnData(root, join(root, '.git'))
      if (realpathSync.native(join(root, '.git')) !== join(root, '.git'))
        throw Error('Git-Daten dieses Projekts liegen außerhalb des Projektordners.')
      return
    }
    if (!marker.isFile()) throw Error('Kein Git-Repository in diesem Projekt.')
    const invalid = () =>
      Error('Git-Verweis in .git ist ungültig oder zeigt aus dem Projekt heraus.')
    if (marker.size > 8192) throw invalid()
    try {
      const match = /^gitdir: ([^\r\n]{1,4096})\r?\n?$/.exec(
        readFileSync(join(root, '.git'), 'utf8'),
      )
      if (!match) throw invalid()
      const target = resolve(root, match[1])
      if (target === root || !target.startsWith(root + sep)) throw invalid()
      if (realpathSync.native(target) !== target || !lstatSync(target).isDirectory())
        throw invalid()
      this.requireOwnData(root, target)
    } catch {
      throw invalid()
    }
  }

  /** Prüft die beidseitige Verknüpfung eines eigenen Worktrees innerhalb des Projektordners. */
  private requireWorktree(link: WorktreeLink) {
    const invalid = () => Error('Worktree-Verknüpfung ist ungültig oder wurde verändert.')
    const root = link.root
    const directory = lstatSync(root, { throwIfNoEntry: false })
    if (
      !directory ||
      directory.isSymbolicLink() ||
      !directory.isDirectory() ||
      realpathSync.native(root) !== root
    )
      throw invalid()
    try {
      const projectRoot = this.projects.root(link.project)
      const parent = dirname(root)
      const expectedParent = join(dirname(projectRoot), basename(projectRoot) + '-nexus-worktrees')
      if (parent !== expectedParent || realpathSync.native(parent) !== parent) throw invalid()
      const marker = lstatSync(join(root, '.git'), { throwIfNoEntry: false })
      if (!marker || marker.isSymbolicLink() || !marker.isFile() || marker.size > 8192)
        throw invalid()
      const match = /^gitdir: ([^\r\n]{1,4096})\r?\n?$/.exec(
        readFileSync(join(root, '.git'), 'utf8'),
      )
      if (!match) throw invalid()
      const target = resolve(root, match[1])
      if (!link.gitdir || target !== link.gitdir) throw invalid()
      const gitdir = lstatSync(target)
      if (
        gitdir.isSymbolicLink() ||
        !gitdir.isDirectory() ||
        realpathSync.native(target) !== target
      )
        throw invalid()
      const commonDir = link.commonDir
      if (!commonDir || !commonDir.startsWith(projectRoot + sep)) throw invalid()
      const common = lstatSync(commonDir, { throwIfNoEntry: false })
      if (!common || !common.isDirectory() || realpathSync.native(commonDir) !== commonDir)
        throw invalid()
      const worktreesDir = join(commonDir, 'worktrees') + sep
      if (
        !target.startsWith(worktreesDir) ||
        target.length === worktreesDir.length ||
        target.slice(worktreesDir.length).includes(sep)
      )
        throw invalid()
      const read = (dir: string, name: string) => {
        const file = join(dir, name)
        const stat = lstatSync(file, { throwIfNoEntry: false })
        if (!stat || stat.isSymbolicLink() || !stat.isFile() || stat.size > 8192) throw invalid()
        return readFileSync(file, 'utf8').trim()
      }
      if (resolve(target, read(target, 'gitdir')) !== join(root, '.git')) throw invalid()
      if (resolve(target, read(target, 'commondir')) !== commonDir) throw invalid()
      const nested = lstatSync(join(commonDir, 'commondir'), { throwIfNoEntry: false })
      if (nested) {
        if (nested.isSymbolicLink() || !nested.isFile() || nested.size > 8192) throw invalid()
        const beyond = resolve(commonDir, readFileSync(join(commonDir, 'commondir'), 'utf8').trim())
        if (!beyond.startsWith(projectRoot + sep) || realpathSync.native(beyond) !== beyond)
          throw invalid()
      }
    } catch {
      throw invalid()
    }
  }

  /** `commondir` verlegt Branches, Objekte und Konfiguration, bei Fremden auch nach außen. */
  private requireOwnData(root: string, dir: string) {
    const file = join(dir, 'commondir')
    const entry = lstatSync(file, { throwIfNoEntry: false })
    if (!entry) return
    const target =
      entry.isFile() && entry.size < 8192 ? resolve(dir, readFileSync(file, 'utf8').trim()) : ''
    if (!target.startsWith(root + sep) || realpathSync.native(target) !== target)
      throw Error('Git-Daten dieses Projekts liegen außerhalb des Projektordners.')
  }

  private base(root: string) {
    return [
      '-C',
      root,
      '--work-tree=' + root,
      '--no-optional-locks',
      '--no-pager',
      '-c',
      'core.fsmonitor=false',
      '-c',
      'core.hooksPath=' + nullDevice,
      '-c',
      'core.quotepath=false',
      '-c',
      'protocol.allow=never',
    ]
  }

  private statusArgs(root: string) {
    return [
      ...this.base(root),
      '-c',
      'status.showUntrackedFiles=all',
      'status',
      '--porcelain=v2',
      '--branch',
      '--untracked-files=all',
      '--ignore-submodules=dirty',
      '-z',
    ]
  }

  /** Liest Name und E-Mail aus der Git-Konfiguration des Benutzers, ohne sie zu verändern. */
  private identity(root: string): Promise<{ name: string; email: string }> {
    const executable = this.options.executable ?? gitProgram(this.options.env)
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      ...this.options.env,
      GIT_TERMINAL_PROMPT: '0',
    }
    const read = (key: string) =>
      new Promise<string | undefined>((resolve) => {
        execFile(
          executable,
          [
            ...(this.options.prefix ?? []),
            '-C',
            root,
            '--no-optional-locks',
            'config',
            '--get',
            key,
          ],
          {
            cwd: root,
            env,
            timeout,
            maxBuffer: 64 * 1024,
            windowsHide: true,
            encoding: 'utf8',
            shell: false,
          },
          (error, stdout) => {
            if (error) return resolve(undefined)
            const value = String(stdout).trim()
            resolve(value || undefined)
          },
        )
      })
    return Promise.all([read('user.name'), read('user.email')]).then(([name, email]) => {
      if (!name || !email || /[\0\r\n]/.test(name + email))
        throw Error('Git-Benutzername oder E-Mail fehlt. user.name und user.email einrichten.')
      return { name, email }
    })
  }

  private run(
    root: string,
    args: string[],
    max: number,
    label: string,
    failure = label + ' nicht lesbar.',
    accept: number[] = [0],
  ): Promise<Result> {
    const executable = this.options.executable ?? gitProgram(this.options.env)
    const baseEnv = this.options.env ?? process.env
    const env: NodeJS.ProcessEnv = {
      ...baseEnv,
      PATH: baseEnv.PATH ?? process.env.PATH ?? '',
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: nullDevice,
      GIT_CEILING_DIRECTORIES: dirname(root),
      GIT_LITERAL_PATHSPECS: '1',
      GIT_NO_LAZY_FETCH: '1',
      GIT_ALLOW_PROTOCOL: 'none',
      NoDefaultCurrentDirectoryInExePath: '1',
      ...(process.platform === 'win32'
        ? { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec }
        : {}),
    }
    const maxError = 64 * 1024
    return new Promise<Result>((resolveRun, rejectRun) => {
      const command = [...(this.options.prefix ?? []), ...(this.filters.get(root) ?? []), ...args]
      const child = spawn(executable, command, {
        cwd: root,
        env,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      const out: Buffer[] = []
      const err: Buffer[] = []
      let outLength = 0
      let errLength = 0
      let truncated = false
      let timedOut = false
      let done = false
      let exited = false
      let closed = false
      let exitCode: number | null = null
      let exitSignal: NodeJS.Signals | null = null
      let killTimer: NodeJS.Timeout | undefined
      const stop = () => {
        if (child.exitCode !== null || child.signalCode !== null) return
        try {
          child.kill()
        } catch {}
        if (!killTimer) {
          killTimer = setTimeout(() => {
            if (child.exitCode === null && child.signalCode === null) {
              try {
                child.kill('SIGKILL')
              } catch {}
            }
          }, 200)
          killTimer.unref()
        }
      }
      const finish = (action: () => void) => {
        if (done) return
        done = true
        clearTimeout(timer)
        if (killTimer) clearTimeout(killTimer)
        action()
      }
      const settle = () => {
        if (done || !exited || !closed) return
        finish(() => {
          const stdout = Buffer.concat(out)
          const stderr = Buffer.concat(err)
          if (timedOut) return rejectRun(Error(label + ' dauert zu lange.'))
          if (truncated) return resolveRun({ out: stdout, truncated: true, code: exitCode ?? 0 })
          if (exitCode !== null && accept.includes(exitCode))
            return resolveRun({ out: stdout, truncated: false, code: exitCode })
          if (exitSignal) return rejectRun(Error(label + ' dauert zu lange.'))
          const message = decoder.decode(stderr)
          if (/not a git repository/i.test(message))
            return rejectRun(Error('Kein Git-Repository in diesem Projekt.'))
          if (
            /unknown option.*write-tree|unrecognized option.*write-tree|unknown option.*name-only|unrecognized option.*name-only/i.test(
              message,
            )
          )
            return rejectRun(Error('Konfliktprüfung nicht möglich. Git-Version prüfen.'))
          if (/already exists/i.test(message)) return rejectRun(Error('Branch existiert bereits.'))
          if (/already used by worktree|already checked out/i.test(message))
            return rejectRun(Error('Branch ist in einem anderen Arbeitsverzeichnis ausgecheckt.'))
          if (/not a valid branch name|not a valid ref name/i.test(message))
            return rejectRun(Error('Ungültiger Branchname.'))
          if (/dubious ownership|safe\.directory/i.test(message))
            return rejectRun(Error('Git verweigert dieses Repository. Besitzer prüfen.'))
          if (/please tell me who you are|unable to auto-detect email|empty ident/i.test(message))
            return rejectRun(
              Error('Git-Benutzername oder E-Mail fehlt. user.name und user.email einrichten.'),
            )
          return rejectRun(Error(failure))
        })
      }
      const timer = setTimeout(() => {
        timedOut = true
        stop()
      }, timeout)
      child.stdout?.on('data', (chunk: Buffer) => {
        if (truncated) return
        const remaining = max - outLength
        if (chunk.length > remaining) {
          if (remaining > 0) {
            out.push(chunk.subarray(0, remaining))
            outLength += remaining
          }
          truncated = true
          stop()
          return
        }
        out.push(chunk)
        outLength += chunk.length
      })
      child.stderr?.on('data', (chunk: Buffer) => {
        if (errLength >= maxError) return
        const remaining = maxError - errLength
        const part = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk
        err.push(part)
        errLength += part.length
      })
      child.stdin?.on('error', () => {})
      child.stdout?.on('error', () => {})
      child.stderr?.on('error', () => {})
      child.on('error', (error: NodeJS.ErrnoException) => {
        finish(() => {
          if (error.code === 'ENOENT')
            rejectRun(Error('Git wurde nicht gefunden. Installation prüfen.'))
          else rejectRun(Error(failure))
        })
      })
      child.on('exit', (code, signal) => {
        exited = true
        exitCode = code
        exitSignal = signal
        settle()
      })
      child.on('close', (code, signal) => {
        closed = true
        exitCode = code
        exitSignal = signal
        settle()
      })
      child.stdin?.end()
    })
  }
}
