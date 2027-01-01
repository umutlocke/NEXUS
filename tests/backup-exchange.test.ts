import { afterEach, beforeEach, expect, it } from 'vitest'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import {
  appendFileSync,
  chmodSync,
  copyFileSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { History } from '../core/history'
import { Exchange, type ExchangeSkillSource } from '../core/exchange'
import { backupBeforeUpgrade, restoreProfile, saveProfile, verifyProfile } from '../core/backup'
import { openProfile } from '../core/profile'
import { schema } from '../core/schema'
import { oldProfile } from './fixtures/old-profile'

let root: string, active: string, file: string, saved: string, copy: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'nexus-austausch-sicherung-'))
  active = join(root, 'aktiv')
  file = join(active, 'nexus.sqlite')
  saved = join(root, 'sicherung')
  copy = join(root, 'kopie')
})
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))

const skill = (): ExchangeSkillSource => ({
  id: 'review',
  name: 'Codeprüfung',
  description: 'Änderungen und Risiken prüfen',
  version: '1.0.0',
  keywords: ['review', 'code'],
  body: 'Prüfe Fehlerfälle und Seiteneffekte.',
  updated: 1767000000000,
})

/** Creates a profile with an imported knowledge entry and an imported skill version. */
function importedProfile() {
  mkdirSync(active, { recursive: true })
  const sourceDir = join(root, 'quelle')
  mkdirSync(sourceDir)
  const sourceHistory = new History(join(sourceDir, 'nexus.sqlite'))
  const source = new Exchange(sourceHistory.memory, sourceDir, () => [skill()])
  const note = sourceHistory.memory.edit({
    type: 'save',
    form: {
      title: 'Geteilt',
      body: 'Inhalt der ersten Fassung',
      summary: 'Kurzfassung',
      source: 'Teambericht',
      tags: ['planung'],
    },
  })!
  const text = source.exportText({
    notes: [{ id: note.id, version: note.version }],
    skills: ['review'],
    projectStable: null,
  })
  const sourceInstallation = source.inventory().installation
  sourceHistory.close()

  const history = new History(file)
  try {
    const exchange = new Exchange(history.memory, active, () => [])
    const preview = exchange.importPreview(text, { projectStable: null, projectContext: false })
    const result = exchange.importApply({
      reference: preview.reference,
      decisions: preview.items.map((item) => ({
        kind: item.kind,
        id: item.id,
        revision: item.revision,
        action: 'import' as const,
      })),
      target: { projectStable: null, projectContext: false },
    })
    expect(result).toMatchObject({ knowledgeImported: 1, skillsImported: 1 })
    return {
      installation: exchange.inventory().installation,
      sourceInstallation,
      noteId: note.id,
      sourceText: text,
    }
  } finally {
    history.close()
  }
}

/** Writes a fresh, valid exchange state into a folder. */
function stateFile(dir: string) {
  const history = new History(':memory:')
  try {
    new Exchange(history.memory, dir, () => []).inventory()
  } finally {
    history.close()
  }
  return join(dir, 'exchange-state.json')
}

const manifestOf = () => JSON.parse(readFileSync(join(saved, 'manifest.json'), 'utf8'))
/** Rewrites the exchange copy and a matching manifest entry, so only content checks can catch it. */
function resealExchange(data: Buffer | string, patch?: (m: Record<string, unknown>) => void) {
  const buffer = typeof data === 'string' ? Buffer.from(data) : data
  writeFileSync(join(saved, 'exchange-state.json'), buffer)
  const m: Record<string, unknown> = manifestOf()
  m.files = [
    {
      name: 'exchange-state.json',
      bytes: buffer.length,
      sha256: createHash('sha256').update(buffer).digest('hex'),
    },
  ]
  patch?.(m)
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(m))
}

it('sichert und stellt Austauschdaten mit Herkunft, Wissenseintrag und Skill-Version wieder her', async () => {
  const data = importedProfile()
  const activeState = readFileSync(join(active, 'exchange-state.json'))
  const sourceItems = JSON.parse(data.sourceText).items as {
    kind: string
    revision: string
    origin: unknown
  }[]
  const knowledge = sourceItems.find((item) => item.kind === 'knowledge')!
  const skillItem = sourceItems.find((item) => item.kind === 'skill')!

  const manifest = await saveProfile(file, saved, 'Test')
  expect(manifest).toMatchObject({
    format: 2,
    kind: 'nexus-profile',
    schema,
    app: 'Test',
    files: [
      {
        name: 'exchange-state.json',
        bytes: activeState.length,
        sha256: createHash('sha256').update(activeState).digest('hex'),
      },
    ],
  })
  expect(readdirSync(saved).sort()).toEqual(['exchange-state.json', 'manifest.json', 'nexus.sqlite'])
  expect(readFileSync(join(saved, 'exchange-state.json')).equals(activeState)).toBe(true)
  expect(readFileSync(join(saved, 'manifest.json'), 'utf8')).not.toContain(root)
  expect(readFileSync(join(saved, 'manifest.json'), 'utf8')).not.toContain('Geteilt')
  if (process.platform !== 'win32') {
    expect(lstatSync(join(saved, 'exchange-state.json')).mode & 0o777).toBe(0o600)
  }
  await expect(verifyProfile(saved)).resolves.toMatchObject({ format: 2 })

  await restoreProfile(saved, copy)
  expect(readFileSync(join(copy, 'exchange-state.json')).equals(activeState)).toBe(true)
  if (process.platform !== 'win32') {
    expect(lstatSync(join(copy, 'exchange-state.json')).mode & 0o777).toBe(0o600)
  }
  // Active profile stays untouched.
  expect(readFileSync(join(active, 'exchange-state.json')).equals(activeState)).toBe(true)

  const restored = new History(join(copy, 'nexus.sqlite'))
  try {
    const exchange = new Exchange(restored.memory, copy, () => [])
    const inventory = exchange.inventory()
    expect(inventory.installation).toBe(data.installation)
    expect(inventory.installation).not.toBe(data.sourceInstallation)
    expect(inventory.notes).toContainEqual(
      expect.objectContaining({ id: data.noteId, title: 'Geteilt', scope: 'Projekt' }),
    )
    expect(restored.memory.read(data.noteId)).toMatchObject({
      body: 'Inhalt der ersten Fassung',
      summary: 'Kurzfassung',
      source: 'Teambericht',
      tags: ['planung'],
    })
    expect(inventory.skills).toEqual([
      expect.objectContaining({
        id: 'review',
        source: 'imported',
        versions: 1,
        version: '1.0.0',
        revision: skillItem.revision,
        origin: skillItem.origin,
      }),
    ])
    // Herkunft und Prüfsummen bleiben beim erneuten Export erhalten.
    const restoredNote = restored.memory.read(data.noteId)
    const back = exchange.exportText({
      notes: [{ id: data.noteId, version: restoredNote.version }],
      skills: ['review'],
      projectStable: null,
    })
    const backItems = JSON.parse(back).items
    expect(backItems.find((item: { kind: string }) => item.kind === 'knowledge')).toMatchObject({
      id: data.noteId,
      revision: knowledge.revision,
      origin: knowledge.origin,
    })
    expect(backItems.find((item: { kind: string }) => item.kind === 'skill')).toMatchObject({
      id: 'review',
      version: '1.0.0',
      revision: skillItem.revision,
      origin: skillItem.origin,
    })
  } finally {
    restored.close()
  }
})

it('sichert Austauschdaten auch vor einer Schemaumstellung', async () => {
  mkdirSync(active, { recursive: true })
  oldProfile(file)
  const helper = join(root, 'hilfe')
  mkdirSync(helper)
  copyFileSync(stateFile(helper), join(active, 'exchange-state.json'))
  const target = (await backupBeforeUpgrade(active, 'Test'))!
  expect(target).toBe(join(active, 'backups', 'vor-schema-' + schema))
  expect(readdirSync(target).sort()).toEqual(['exchange-state.json', 'manifest.json', 'nexus.sqlite'])
  const manifest = await verifyProfile(target)
  expect(manifest).toMatchObject({
    format: 2,
    schema: 0,
    files: [{ name: 'exchange-state.json' }],
  })
  await restoreProfile(target, copy)
  expect(existsSync(join(copy, 'exchange-state.json'))).toBe(true)
})

it('sichert Profile ohne Austauschdatei mit leerer Dateiliste', async () => {
  mkdirSync(active, { recursive: true })
  new History(file).close()
  const manifest = await saveProfile(file, saved, 'Test')
  expect(manifest).toMatchObject({ format: 2, files: [] })
  expect(readdirSync(saved).sort()).toEqual(['manifest.json', 'nexus.sqlite'])
  await restoreProfile(saved, copy)
  expect(readdirSync(copy)).toEqual(['nexus.sqlite'])
})

it('liest ältere Sicherungen im Format 1 weiter und übernimmt dort keinen Austauschbestand', async () => {
  mkdirSync(active, { recursive: true })
  new History(file).close()
  const helper = join(root, 'hilfe')
  mkdirSync(helper)
  copyFileSync(stateFile(helper), join(active, 'exchange-state.json'))
  const activeState = JSON.parse(readFileSync(join(active, 'exchange-state.json'), 'utf8'))
  await saveProfile(file, saved, 'Test')
  const m: Record<string, unknown> = manifestOf()
  delete m.files
  m.format = 1
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(m))
  // Format 1 kannte die Datei nicht. Eine beiseitegelegte Datei wird nicht übernommen.
  expect(existsSync(join(saved, 'exchange-state.json'))).toBe(true)
  await expect(verifyProfile(saved)).resolves.toMatchObject({ format: 1 })
  await restoreProfile(saved, copy)
  expect(readdirSync(copy)).toEqual(['nexus.sqlite'])

  const restored = new History(join(copy, 'nexus.sqlite'))
  try {
    const exchange = new Exchange(restored.memory, copy, () => [])
    const inventory = exchange.inventory()
    expect(inventory.installation).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(inventory.installation).not.toBe(activeState.installation)
    expect(readdirSync(copy).sort()).toEqual(['exchange-state.json', 'nexus.sqlite'])
  } finally {
    restored.close()
  }
})

it('weist Sicherungen mit fehlender oder nicht aufgeführter Austauschdatei ab', async () => {
  importedProfile()
  await saveProfile(file, saved, 'Test')
  const before = readFileSync(join(saved, 'manifest.json'))
  const state = readFileSync(join(saved, 'exchange-state.json'))

  rmSync(join(saved, 'exchange-state.json'))
  await expect(verifyProfile(saved)).rejects.toThrow(/unvollständig/)
  await expect(restoreProfile(saved, copy)).rejects.toThrow(/unvollständig/)
  expect(existsSync(copy)).toBe(false)

  writeFileSync(join(saved, 'exchange-state.json'), state)
  const m = JSON.parse(before.toString())
  m.files = []
  writeFileSync(join(saved, 'manifest.json'), JSON.stringify(m))
  await expect(restoreProfile(saved, copy)).rejects.toThrow(/nicht aufgeführte/)
  expect(existsSync(copy)).toBe(false)
  expect(readFileSync(join(active, 'exchange-state.json')).equals(state)).toBe(true)
})

const damage: [string, () => void, RegExp][] = [
  [
    'fehlende Austauschdatei',
    () => rmSync(join(saved, 'exchange-state.json')),
    /unvollständig/,
  ],
  [
    'nachträglich veränderte Austauschdatei',
    () => appendFileSync(join(saved, 'exchange-state.json'), '\n'),
    /Prüfsumme/,
  ],
  [
    'veraltete Austauschdatei aus früherer Sicherung',
    () => {
      const older = join(root, 'aelter')
      mkdirSync(older)
      copyFileSync(stateFile(older), join(saved, 'exchange-state.json'))
    },
    /Prüfsumme/,
  ],
  [
    'beschädigtes JSON mit passendem Manifest',
    () => resealExchange('{'),
    /beschädigt/,
  ],
  [
    'unbekanntes oder neueres Format mit passendem Manifest',
    () =>
      resealExchange(
        JSON.stringify({
          format: 'nexus-exchange-state',
          version: 2,
          installation: '00000000-0000-4000-8000-000000000000',
          origins: [],
          skills: [],
        }),
      ),
    /ungültiges Format/,
  ],
  [
    'Zugangsschlüssel in der Austauschdatei',
    () => {
      const raw = JSON.parse(readFileSync(join(active, 'exchange-state.json'), 'utf8'))
      raw.skills[0].versions[0].data.body = 'sk-proj-' + 'Test0'.repeat(8)
      resealExchange(JSON.stringify(raw, null, 2) + '\n')
    },
    /Zugangsschlüssel/,
  ],
  [
    'Austauschdatei über 5 MiB',
    () => resealExchange(Buffer.alloc(5 * 1024 * 1024 + 1, 0x20)),
    /Ungültiges Sicherungsmanifest/,
  ],
]
it.each(damage)('weist bei der Wiederherstellung ab: %s', async (_name, apply, message) => {
  importedProfile()
  const liveState = readFileSync(join(active, 'exchange-state.json'))
  const liveDb = readFileSync(file)
  await saveProfile(file, saved, 'Test')
  apply()
  await expect(restoreProfile(saved, copy)).rejects.toThrow(message)
  expect(existsSync(copy)).toBe(false)
  expect(readFileSync(join(active, 'exchange-state.json')).equals(liveState)).toBe(true)
  expect(readFileSync(file).equals(liveDb)).toBe(true)
})

it.skipIf(process.platform === 'win32')(
  'weist eine Verknüpfung anstelle der Austauschdatei ab',
  async () => {
    importedProfile()
    await saveProfile(file, saved, 'Test')
    const target = join(root, 'ziel.json')
    writeFileSync(target, readFileSync(join(active, 'exchange-state.json')))
    rmSync(join(saved, 'exchange-state.json'))
    symlinkSync(target, join(saved, 'exchange-state.json'))
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/unvollständig/)
    expect(existsSync(copy)).toBe(false)
  },
)

it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
  'weist eine gesperrte Austauschdatei ab, ohne halbe Sicherung oder Wiederherstellung zu hinterlassen',
  async () => {
    importedProfile()
    const state = join(active, 'exchange-state.json')
    chmodSync(state, 0o000)
    try {
      await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/Kein Zugriff/)
      expect(existsSync(saved)).toBe(false)
    } finally {
      chmodSync(state, 0o600)
    }
    await saveProfile(file, saved, 'Test')
    const savedState = join(saved, 'exchange-state.json')
    chmodSync(savedState, 0o000)
    try {
      await expect(verifyProfile(saved)).rejects.toThrow(/Kein Zugriff/)
      await expect(restoreProfile(saved, copy)).rejects.toThrow(/Kein Zugriff/)
      expect(existsSync(copy)).toBe(false)
    } finally {
      chmodSync(savedState, 0o600)
    }
    await expect(restoreProfile(saved, copy)).resolves.toMatchObject({ format: 2 })
    expect(existsSync(join(copy, 'exchange-state.json'))).toBe(true)
  },
)

it('bricht ab, wenn sich die Austauschdatei während der Sicherung ändert', async () => {
  importedProfile()
  const other = join(root, 'andere')
  mkdirSync(other)
  const changed = readFileSync(stateFile(other))
  const dbBefore = readFileSync(file)
  const pending = saveProfile(file, saved, 'Test')
  writeFileSync(join(active, 'exchange-state.json'), changed)
  await expect(pending).rejects.toThrow(/während der Sicherung geändert/)
  expect(existsSync(saved)).toBe(false)
  expect(readFileSync(join(active, 'exchange-state.json')).equals(changed)).toBe(true)
  expect(readFileSync(file).equals(dbBefore)).toBe(true)
})

it('hält Schlüssel aus Datenbank, Sicherung, Austauschdatei und Wiederherstellung heraus', async () => {
  const key = 'sk-proj-' + 'Test0'.repeat(8)
  const vault = {
    available: async () => true,
    encrypt: async (text: string) => Buffer.from(Buffer.from(text).map((b) => b ^ 0x5a)),
    decrypt: async (data: Buffer) => Buffer.from(data.map((b) => b ^ 0x5a)).toString(),
  }
  mkdirSync(active, { recursive: true })
  const history = new History(file)
  try {
    history.memory.edit({ type: 'save', form: { title: 'Notiz', body: 'Kein Schlüssel' } })
    await history.secrets(join(active, 'secrets'), vault).save('openai', key)
    const helper = join(root, 'hilfe')
    mkdirSync(helper)
    copyFileSync(stateFile(helper), join(active, 'exchange-state.json'))
    await saveProfile(file, saved, 'Test')
    expect(readdirSync(saved).sort()).toEqual([
      'exchange-state.json',
      'manifest.json',
      'nexus.sqlite',
    ])
    for (const name of readdirSync(saved)) {
      const bytes = readFileSync(join(saved, name))
      expect(bytes.includes('Test0')).toBe(false)
      expect(bytes.includes(key)).toBe(false)
    }
    expect(readFileSync(join(saved, 'exchange-state.json'), 'utf8')).not.toMatch(/sk-/)
    expect(readFileSync(join(saved, 'manifest.json'), 'utf8')).not.toContain(root)

    await restoreProfile(saved, copy)
    expect(existsSync(join(copy, 'secrets'))).toBe(false)
    for (const name of readdirSync(copy))
      expect(readFileSync(join(copy, name)).includes('Test0')).toBe(false)
    const restored = new History(join(copy, 'nexus.sqlite'))
    try {
      const other = restored.secrets(join(copy, 'secrets'), vault)
      expect((await other.list())[0].state).toBe('fehlt')
    } finally {
      restored.close()
    }
  } finally {
    history.close()
  }
})

it('verweigert die Sicherung, wenn die Austauschdatei einen Schlüssel enthält', async () => {
  importedProfile()
  const raw = JSON.parse(readFileSync(join(active, 'exchange-state.json'), 'utf8'))
  raw.skills[0].versions[0].data.body = 'sk-proj-' + 'Test0'.repeat(8)
  writeFileSync(join(active, 'exchange-state.json'), JSON.stringify(raw, null, 2) + '\n')
  await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/Zugangsschlüssel/)
  expect(existsSync(saved)).toBe(false)
})

it('weist Junctions und harte Links anstelle der Austauschdatei ab', async () => {
  importedProfile()
  const state = join(active, 'exchange-state.json')
  const data = readFileSync(state)
  const foreign = join(root, 'fremd')
  mkdirSync(foreign)
  writeFileSync(join(foreign, 'ziel.json'), data)
  const swaps = [
    (path: string) => symlinkSync(foreign, path, 'junction'),
    (path: string) => linkSync(join(foreign, 'ziel.json'), path),
  ]
  for (const swap of swaps) {
    rmSync(state)
    swap(state)
    await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/keine reguläre Einzeldatei/)
    expect(existsSync(saved)).toBe(false)
    rmSync(state)
    writeFileSync(state, data)
  }
  await saveProfile(file, saved, 'Test')
  const copied = join(saved, 'exchange-state.json')
  for (const swap of swaps) {
    rmSync(copied)
    swap(copied)
    await expect(restoreProfile(saved, copy)).rejects.toThrow(/unvollständig/)
    expect(existsSync(copy)).toBe(false)
  }
  expect(readFileSync(join(foreign, 'ziel.json')).equals(data)).toBe(true)
})

/** Opens the file without sharing, as a virus scanner or a backup program can do on Windows. */
async function seize(path: string) {
  const program = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$f=[IO.File]::Open($env:NEXUS_LOCK,'Open','Read','None');'gesperrt';[void][Console]::In.ReadLine();$f.Close()",
    ],
    { env: { ...process.env, NEXUS_LOCK: path }, windowsHide: true },
  )
  const ended = once(program, 'exit')
  await once(program.stdout, 'data')
  return async () => {
    program.stdin.end('\n')
    await ended
  }
}
it.runIf(process.platform === 'win32')(
  'wartet beim Upgrade eine kurze Windows-Sperre der Austauschdatei ab',
  async () => {
    importedProfile()
    const db = new DatabaseSync(file)
    db.exec('PRAGMA user_version=' + (schema - 1))
    db.close()
    const state = join(active, 'exchange-state.json')
    const release = await seize(state)
    try {
      await expect(saveProfile(file, saved, 'Test')).rejects.toThrow(/Kein Zugriff/)
      expect(existsSync(saved)).toBe(false)
      await expect(openProfile(active, 'Test', [1])).rejects.toThrow(/Kein Zugriff.*Versuche: 2/)
      const opening = openProfile(active, 'Test', [1500])
      await release()
      ;(await opening).close()
    } finally {
      await release()
    }
    const kept = join(active, 'backups', 'vor-schema-' + schema)
    expect(readFileSync(join(kept, 'exchange-state.json')).equals(readFileSync(state))).toBe(true)
  },
)
