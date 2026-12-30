import type { Entry, Project } from '../shared/project'

export type Found = { project: string; path: string }
export const limits = { folders: 400, files: 5000 }
const skipped = new Set(['.git', '.hg', '.svn', 'node_modules', '__pycache__', '.venv', '.cache'])
/** Names that usually hold credentials never become a hit. */
const secret =
  /^\.env(\.|$)|^id_(rsa|dsa|ecdsa|ed25519)|\.(pem|key|pfx|p12|kdbx)$|^\.(npmrc|netrc|pgpass)$/i

/**
 * Lists names in the approved projects through the same call as the project window, so its limits
 * apply unchanged. Folders near the top come first. File contents are never read.
 */
export async function listFiles(
  projects: Project[],
  entries: (ref: { id: string; path: string }) => Promise<Entry[]>,
  stopped: () => boolean,
) {
  const files: Found[] = []
  let partial = false
  for (const { id } of projects) {
    const queue = ['']
    let seen = 0
    for (let path; (path = queue.shift()) !== undefined;) {
      if (stopped()) return { files, partial: true }
      if (seen++ >= limits.folders || files.length >= limits.files) {
        partial = true
        break
      }
      let rows: Entry[]
      try {
        rows = await entries({ id, path })
      } catch {
        // A locked, huge or removed folder must not hide the others.
        partial = true
        continue
      }
      for (const row of rows) {
        const next = path ? path + '/' + row.name : row.name
        if (row.folder) {
          if (!skipped.has(row.name)) queue.push(next)
        } else if (!secret.test(row.name)) files.push({ project: id, path: next })
      }
    }
  }
  return { files, partial }
}

/** Matches in the file name rank before matches in the folder. */
export function pickFiles(files: Found[], words: string[], count: number) {
  if (!words.length) return []
  const rank = (f: Found) => {
    const name = f.path.split('/').pop()!.toLowerCase()
    return name.startsWith(words[0]) ? 0 : words.every((w) => name.includes(w)) ? 1 : 2
  }
  return files
    .filter((f) => words.every((w) => f.path.toLowerCase().includes(w)))
    .map((f) => [rank(f), f] as const)
    .sort((a, b) => a[0] - b[0] || a[1].path.length - b[1].path.length)
    .slice(0, count)
    .map(([, f]) => f)
}
