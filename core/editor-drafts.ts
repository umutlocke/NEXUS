import { createHash, randomUUID } from 'node:crypto'
import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeSync,
} from 'node:fs'
import { join } from 'node:path'
import {
  editorDraft,
  editorDraftInput,
  editorDraftRef,
  editorSession,
  editorSessionInput,
  type EditorDraft,
  type EditorDraftInput,
  type EditorDraftRef,
  type EditorSession,
  type EditorSessionInput,
} from '../shared/editor'

const key = (path: string) => createHash('sha256').update(path, 'utf8').digest('hex')

/** Crash-safe, project-scoped draft store outside the profile database. */
export class EditorDrafts {
  constructor(private root: string) {
    mkdirSync(root, { recursive: true, mode: 0o700 })
  }
  private directory(project: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(project))
      throw Error('Ungültiges Projekt.')
    const dir = join(this.root, project.toLowerCase())
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    return dir
  }
  private write(dir: string, name: string, data: unknown) {
    const target = join(dir, name)
    const temp = target + '.' + randomUUID() + '.tmp'
    const text = JSON.stringify(data)
    const fd = openSync(temp, 'wx', 0o600)
    try {
      try {
        writeSync(fd, text, 0, 'utf8')
        fsyncSync(fd)
      } finally {
        closeSync(fd)
      }
      renameSync(temp, target)
    } catch (error) {
      try {
        rmSync(temp, { force: true })
      } catch {}
      throw error
    }
    try {
      const handle = openSync(dir, 'r')
      try {
        fsyncSync(handle)
      } finally {
        closeSync(handle)
      }
    } catch {}
  }
  list(project: string): EditorDraft[] {
    const dir = this.directory(project)
    const drafts: EditorDraft[] = []
    let names: string[] = []
    try {
      names = readdirSync(dir)
    } catch {
      return drafts
    }
    for (const name of names) {
      if (!/^[0-9a-f]{64}\.json$/.test(name)) continue
      try {
        const parsed = editorDraft.safeParse(JSON.parse(readFileSync(join(dir, name), 'utf8')))
        if (!parsed.success || parsed.data.project !== project) continue
        if (name !== key(parsed.data.path) + '.json') continue
        drafts.push(parsed.data)
      } catch {
        // A corrupt draft must not block the editor or other drafts.
      }
    }
    return drafts.sort((a, b) => b.updated - a.updated)
  }
  saveDraft(input: EditorDraftInput): EditorDraft {
    const data = editorDraftInput.parse(input)
    const draft: EditorDraft = { ...data, updated: Date.now() }
    this.write(this.directory(data.project), key(data.path) + '.json', draft)
    return draft
  }
  removeDraft(input: EditorDraftRef): void {
    const data = editorDraftRef.parse(input)
    rmSync(join(this.directory(data.project), key(data.path) + '.json'), { force: true })
  }
  readSession(project: string): EditorSession | null {
    const dir = this.directory(project)
    try {
      const parsed = editorSession.safeParse(
        JSON.parse(readFileSync(join(dir, 'session.json'), 'utf8')),
      )
      return parsed.success && parsed.data.project === project ? parsed.data : null
    } catch {
      return null
    }
  }
  saveSession(input: EditorSessionInput): EditorSession {
    const data = editorSessionInput.parse(input)
    const session: EditorSession = { ...data, updated: Date.now() }
    this.write(this.directory(data.project), 'session.json', session)
    return session
  }
}
