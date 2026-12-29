import { it, expect, afterEach } from 'vitest'
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  linkSync,
  symlinkSync,
  rmSync,
  chmodSync,
  lstatSync,
  renameSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Proposals } from '../core/proposals'
import type { Invoke } from '../core/harness'
import { History } from '../core/history'
let root: string, db: History
function setup() {
  root = mkdtempSync(join(tmpdir(), 'nexus-project-'))
  db = new History(':memory:')
  mkdirSync(join(root, 'src'))
  writeFileSync(join(root, 'src', 'a.ts'), 'Ä\r\n')
  const p = db.projects
  const { id } = p.add(root)[0]
  return { p, id, ref: { id, path: 'src/a.ts' } }
}
afterEach(() => {
  db.close()
  rmSync(root, { recursive: true, force: true })
})
it('verwaltet mehrere Projekte und vergisst nur den Verweis', () => {
  const { p, id, ref } = setup()
  p.add(root)
  expect(p.add(join(root, 'src'))).toHaveLength(2)
  expect(p.source(ref).text).toBe('Ä\r\n')
  expect(p.forget(id)).toHaveLength(1)
  expect(() => p.source(ref)).toThrow()
  expect(p.entries({ id: p.list()[0].id, path: '' })[0].name).toBe('a.ts')
})
it('sperrt Ausbrüche, sensible Dateien und Verknüpfungen', () => {
  const { p, id } = setup()
  writeFileSync(join(root, '.env'), 'privat')
  symlinkSync(join(root, 'src'), join(root, 'link'), 'junction')
  linkSync(join(root, 'src', 'a.ts'), join(root, 'hard'))
  for (const path of [
    '../test',
    '/src',
    'src\\a.ts',
    'src/a.ts:stream',
    '.env',
    'link/a.ts',
    'hard',
    'src/a.ts',
  ])
    expect(() => p.source({ id, path })).toThrow()
  expect(p.entries({ id, path: '' }).map((x) => x.name)).not.toContain('.env')
})
it('bindet Schreibrechte an Projekt und Sitzung und verhindert Überschreiben', () => {
  const { p, id, ref } = setup()
  const version = p.source(ref).version
  expect(() => p.write({ ...ref, version, text: 'x' })).toThrow()
  p.permit(id, () => false)
  expect(() => p.create(ref)).toThrow()
  p.permit(id, () => true)
  expect(() => p.create(ref)).toThrow()
  expect(() => p.create({ id, path: '../test' })).toThrow()
  expect(() => p.create({ id, path: '/neu.md' })).toThrow()
  expect(p.entries({ id, path: '' }).map((r) => r.name)).not.toContain('neu.md')
  expect(p.create({ id, path: 'src/neu.md' }).text).toBe('')
  const edited = p.write({ ...ref, version, text: 'neu' })
  expect(edited.undo).toBe(true)
  expect(() => p.write({ ...ref, version, text: 'zweiter Agent' })).toThrow(/extern/)
  expect(p.write({ ...ref, version: edited.version }).text).toBe('Ä\r\n')
  p.permit(id, () => true)
  expect(() => p.write({ ...ref, version, text: 'x' })).toThrow()
})
it('verwirft Rücknahme nach externer Änderung', () => {
  const { p, id, ref } = setup()
  p.permit(id, () => true)
  const edited = p.write({ ...ref, version: p.source(ref).version, text: 'neu' })
  writeFileSync(join(root, 'src', 'a.ts'), 'extern')
  expect(p.source(ref).undo).toBe(false)
  expect(() => p.write({ ...ref, version: edited.version })).toThrow()
  expect(p.source(ref).text).toBe('extern')
})
function prepare(invoke: Invoke, approve = true, context = 'allow') {
  const { p, id, ref } = setup()
  const position = db.team.save({
    type: 'position',
    name: 'Test',
    unit: null,
    policy: {
      online: 'allow',
      review: 'allow',
      context,
      contact: 'allow',
      filesRead: 'allow',
      filesEdit: 'allow',
    },
  })
  const agent = String(
    db.team.save({
      type: 'agent',
      position,
      name: 'Ada',
      model: 'mini',
      provider: 'codex',
      instructions: '',
    }),
  )
  const input = { ...ref, agent, instruction: 'Ändern', version: p.source(ref).version }
  const service = new Proposals(
    db,
    invoke,
    () => {},
    () => approve,
  )
  const ok = { ready: true, version: '1', label: 'Test' }
  return {
    p,
    id,
    ref,
    service,
    start: () => service.start(input, { codex: ok, claude: ok, ollama: ok, studio: ok }),
  }
}
it('schickt erst nach Freigabe den Dateiinhalt ohne Projektpfad und schreibt nie selbst', async () => {
  const { p, id, ref, start } = prepare(async (_provider, prompt) => {
    expect(prompt).not.toContain(root)
    expect(JSON.parse(prompt).inhalt).toBe('Ä\r\n')
    return JSON.stringify({ text: 'neu\n' })
  })
  await expect(start()).rejects.toThrow(/freischalten/)
  p.permit(id, () => true)
  expect(await start()).toBe('neu\r\n')
  expect(db.usage.recent().map((r) => r.source)).toEqual(['Dateivorschlag'])
  expect(p.source(ref).text).toBe('Ä\r\n')
})
it.each([
  [false, 'allow'],
  [true, 'deny'],
] as const)('prüft Einwilligung %s und Kontext %s', async (approve, context) => {
  let called = false
  const { p, id, start } = prepare(
    async () => {
      called = true
      return ''
    },
    approve,
    context,
  )
  p.permit(id, () => true)
  await expect(start()).rejects.toThrow()
  expect(called).toBe(false)
})
it('verwirft Antworten mit Zielpfad und beendet die Sperre', async () => {
  const { p, id, start, service } = prepare(async () =>
    JSON.stringify({ text: 'x', path: 'neu.ts' }),
  )
  p.permit(id, () => true)
  await expect(start()).rejects.toThrow(/Ungültiger/)
  expect(service.active).toBeNull()
})
it('sperrt konkurrierende Agenten und stoppt Anfragen', async () => {
  const { p, id, start, service } = prepare(
    async (_p, _q, s) =>
      new Promise((_, reject) => s.addEventListener('abort', () => reject(Error('Stopp')))),
  )
  p.permit(id, () => true)
  const pending = start()
  await expect(start()).rejects.toThrow(/läuft/)
  service.stop()
  await expect(pending).rejects.toThrow(/Stopp/)
  expect(service.active).toBeNull()
})
it('verwirft einen veralteten Agentenvorschlag bei externer Änderung', async () => {
  const { p, id, start, ref, service } = prepare(async () => {
    writeFileSync(join(root, 'src', 'a.ts'), 'anderer Stand')
    return JSON.stringify({ text: 'Vorschlag' })
  })
  p.permit(id, () => true)
  await expect(start()).rejects.toThrow(/geändert/)
  expect(p.source(ref).text).toBe('anderer Stand')
  expect(service.active).toBeNull()
})
it('verhindert Schreibzugriff über einen verlinkten Unterordner', () => {
  const { p, id, ref } = setup()
  p.permit(id, () => true)
  symlinkSync(join(root, 'src'), join(root, 'link'), 'junction')
  const version = p.source(ref).version
  expect(() => p.create({ id, path: 'link/neu.md' })).toThrow()
  expect(() => p.write({ id, path: 'link/a.ts', version, text: 'x' })).toThrow()
  expect(p.source(ref).text).toBe('Ä\r\n')
  expect(p.entries({ id, path: 'src' }).map((x) => x.name)).toEqual(['a.ts'])
})
it('R5: verweigert Git-Schreiben bis zur ausdrücklichen Freigabe und entzieht sie beim Sperren', () => {
  const { p, id } = setup()
  expect(() => p.requireWrite(id)).toThrow(/schreibgeschützt/)
  p.permit(id, () => false)
  expect(() => p.requireWrite(id)).toThrow(/schreibgeschützt/)
  p.permit(id, () => true)
  expect(() => p.requireWrite(id)).not.toThrow()
  p.permit(id, () => true)
  expect(() => p.requireWrite(id)).toThrow(/schreibgeschützt/)
  p.forget(id)
  expect(() => p.requireWrite(id)).toThrow(/entfernt oder ersetzt/)
})
it('vererbt Schreibrechte nicht an separat geöffnete Projekte', () => {
  const { p, id, ref } = setup()
  p.permit(id, () => true)
  const second = p.add(join(root, 'src'))[0]
  expect(second.writable).toBe(false)
  expect(() =>
    p.write({ id: second.id, path: 'a.ts', version: p.source(ref).version, text: 'x' }),
  ).toThrow(/schreibgeschützt/)
})
it('behält registrierte Ordner und entzieht Schreibrechte beim Neustart', () => {
  setup()
  db.close()
  const path = join(root, 'local.sqlite')
  db = new History(path)
  const { id } = db.projects.add(root)[0]
  db.projects.permit(id, () => true)
  db.close()
  db = new History(path)
  expect(db.projects.list()).toMatchObject([{ id, writable: false }])
  expect(db.projects.source({ id, path: 'src/a.ts' }).text).toBe('Ä\r\n')
  expect(() => db.projects.create({ id, path: 'neu.md' })).toThrow()
})
it('sperrt besondere Dateirechte und weitere sensible Namen', () => {
  const { p, id, ref } = setup()
  p.permit(id, () => true)
  writeFileSync(join(root, 'id_ecdsa'), 'geheim')
  writeFileSync(join(root, 'zugang.kdbx'), 'geheim')
  expect(() => p.source({ id, path: 'id_ecdsa' })).toThrow()
  expect(() => p.source({ id, path: 'zugang.kdbx' })).toThrow()
  expect(p.entries({ id, path: '' }).map((x) => x.name)).not.toContain('id_ecdsa')
  if (process.platform !== 'win32') {
    const file = join(root, 'src', 'a.ts')
    const version = p.source(ref).version
    chmodSync(file, 0o4755)
    if (lstatSync(file).mode & 0o4000) {
      expect(() => p.write({ ...ref, version, text: 'x' })).toThrow(/besondere Rechte/)
      expect(p.source(ref).text).toBe('Ä\r\n')
    }
    chmodSync(file, 0o644)
    expect(p.write({ ...ref, version: p.source(ref).version, text: 'neu' }).text).toBe('neu')
  }
})

it('prüft die Projektidentität vor jeder Operation', () => {
  const { p, id, ref } = setup()
  p.permit(id, () => true)
  const version = p.source(ref).version
  const replacement = mkdtempSync(join(tmpdir(), 'nexus-ersatz-'))
  rmSync(root, { recursive: true, force: true })
  renameSync(replacement, root)
  expect(() => p.source(ref)).toThrow(/ersetzt/)
  expect(() => p.entries({ id, path: '' })).toThrow(/ersetzt/)
  expect(() => p.create({ id, path: 'neu.md' })).toThrow(/ersetzt/)
  expect(() => p.write({ ...ref, version, text: 'x' })).toThrow(/ersetzt/)
})

it('begrenzt Größe und Kodierung', () => {
  const { p, id } = setup()
  for (const data of [Buffer.from([255]), Buffer.from([0]), Buffer.alloc(262145, 65)]) {
    writeFileSync(join(root, 'too'), data)
    expect(() => p.source({ id, path: 'too' })).toThrow()
  }
})
