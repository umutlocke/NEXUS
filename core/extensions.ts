import { readFile, stat } from 'node:fs/promises'
import { join, delimiter, isAbsolute } from 'node:path'
import { homedir } from 'node:os'
import type { Snapshot, Provider } from '../shared/api'
import { labels } from '../shared/models'

export async function probeAll(
  probe: (p: Provider, signal: AbortSignal) => Promise<Snapshot['providers'][Provider]>,
  timeout = 15000,
) {
  const entries = await Promise.all(
    (Object.keys(labels) as Provider[]).map(async (p) => {
      const signal = AbortSignal.timeout(timeout)
      try {
        const result = await Promise.race([
          probe(p, signal),
          new Promise<never>((_, reject) =>
            signal.addEventListener('abort', () => reject(Error()), { once: true }),
          ),
        ])
        return [p, result] as const
      } catch {
        return [p, { ready: false, label: 'Prüfung fehlgeschlagen', version: '' }] as const
      }
    }),
  )
  return Object.fromEntries(entries) as Snapshot['providers']
}

// Only read package metadata from conventional npm locations. Never run a discovered command.
export async function geminiVersion(
  roots = [
    join(homedir(), '.local', 'lib'),
    ...(process.env.APPDATA ? [join(process.env.APPDATA, 'npm')] : []),
    ...(process.env.PATH ?? '')
      .split(delimiter)
      .filter((r) => isAbsolute(r) && !r.startsWith('\\\\'))
      .map((r) => (process.platform === 'win32' ? r : join(r, '..', 'lib'))),
  ],
) {
  for (const root of new Set(roots)) {
    try {
      const path = join(root, 'node_modules', '@google', 'gemini-cli', 'package.json')
      const info = await stat(path)
      if (!info.isFile() || info.size > 128000) continue
      const pkg = JSON.parse(await readFile(path, 'utf8'))
      if (
        pkg.name === '@google/gemini-cli' &&
        typeof pkg.version === 'string' &&
        /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(pkg.version) &&
        pkg.version.length < 64
      )
        return pkg.version as string
    } catch {
      continue
    }
  }
  return ''
}
