import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from '../core/history'
import { restoreProfile, saveProfile } from '../core/backup'
import { redact, safeExport } from '../shared/secrets'

// Artificial values in the format of real keys.
const openai = 'sk-proj-' + 'Test0'.repeat(8)
const anthropic = 'sk-ant-' + 'Test1'.repeat(8)
let root: string, history: History, open: boolean
const vault = {
  available: async () => open,
  encrypt: async (text: string) => Buffer.from(Buffer.from(text).map((b) => b ^ 0x5a)),
  decrypt: async (data: Buffer) => Buffer.from(data.map((b) => b ^ 0x5a)).toString(),
}
const secrets = () => history.secrets(join(root, 'secrets'), vault)
const files = () => readdirSync(join(root, 'secrets'))
beforeEach(() => {
  open = true
  root = mkdtempSync(join(tmpdir(), 'nexus-secrets-'))
  history = new History(join(root, 'nexus.sqlite'))
})
afterEach(() => {
  history.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})

it('hält Schlüssel aus Datenbank, Statusanzeige und Sicherung heraus', async () => {
  await secrets().save('openai', openai)
  expect(await secrets().use('openai', async (key) => key === openai)).toBe(true)
  expect(JSON.stringify(await secrets().list())).not.toMatch(/sk-|Test0|[0-9a-f]{8}-/)
  expect(readFileSync(join(root, 'nexus.sqlite')).includes('Test0')).toBe(false)
  await saveProfile(join(root, 'nexus.sqlite'), join(root, 'sicherung'), 'Test')
  expect(readdirSync(join(root, 'sicherung')).sort()).toEqual(['manifest.json', 'nexus.sqlite'])
  await restoreProfile(join(root, 'sicherung'), join(root, 'kopie'))
  const copy = new History(join(root, 'kopie', 'nexus.sqlite'))
  try {
    const other = copy.secrets(join(root, 'kopie', 'secrets'), vault)
    expect((await other.list())[0].state).toBe('fehlt')
    await expect(other.use('openai', async () => 1)).rejects.toThrow(/nicht lesbar/)
  } finally {
    copy.close()
  }
})
it('startet keinen Adapter ohne lesbaren Schlüssel', async () => {
  const work = vi.fn(async () => 'gestartet')
  await expect(secrets().use('openai', work)).rejects.toThrow(/kein Schlüssel/)
  await secrets().save('openai', openai)
  open = false
  expect((await secrets().list()).map((r) => r.state)).toEqual(['gesperrt', 'gesperrt'])
  await expect(secrets().use('openai', work)).rejects.toThrow(/gesperrt/)
  await expect(secrets().save('openai', openai)).rejects.toThrow(/gesperrt/)
  open = true
  writeFileSync(join(root, 'secrets', files()[0]), 'defekt')
  await expect(secrets().use('openai', work)).rejects.toThrow(/nicht lesbar/)
  expect(work).not.toHaveBeenCalled()
})
it('gibt einen Schlüssel nie für einen anderen Anbieter heraus', async () => {
  await secrets().save('openai', openai)
  const [first] = files()
  await secrets().save('anthropic', anthropic)
  const second = files().find((f) => f !== first)!
  renameSync(join(root, 'secrets', first), join(root, 'secrets', second))
  await expect(secrets().use('anthropic', async (k) => k)).rejects.toThrow(/nicht lesbar/)
})
it('ersetzt und entfernt Schlüssel ohne Reste', async () => {
  await secrets().save('openai', openai)
  const before = files()
  await secrets().save('openai', openai + 'x')
  expect(files()).toHaveLength(1)
  expect(files()).not.toEqual(before)
  secrets().remove('openai')
  expect(files()).toEqual([])
  expect((await secrets().list())[0]).toEqual({ slot: 'openai', state: 'leer', saved: null })
})
it('entfernt Schlüssel aus Fehlern und lehnt falsche Eingaben ohne Wiederholung ab', async () => {
  await secrets().save('openai', openai)
  const failure = secrets().use('openai', async (key) => {
    throw Error('401 bei ' + key, { cause: key })
  })
  const error = await failure.catch((e) => e)
  expect(error.message).toBe('401 bei [Schlüssel entfernt]')
  expect(error.cause).toBeUndefined()
  for (const wrong of [anthropic, 'geheim', openai + '\n'])
    try {
      await secrets().save('openai', wrong)
      expect.unreachable()
    } catch (e) {
      expect((e as Error).message).not.toContain(wrong.trim())
    }
})
it('stoppt Exporte mit erkennbaren Schlüsseln', () => {
  const note = history.memory.edit({
    type: 'save',
    form: { title: 'Zugang', body: 'Schlüssel ' + openai },
  })!
  expect(() => history.memory.exportFile([{ id: note.id, version: 1 }])).toThrow(/Zugangsschlüssel/)
  for (const text of [anthropic, 'ghp_' + 'a1'.repeat(18), '-----BEGIN RSA PRIVATE KEY-----'])
    expect(() => safeExport('x ' + text)).toThrow(/Zugangsschlüssel/)
  for (const text of ['sk-loading-animation-wrapper-element', 'task-2026-ABCDEFGHIJKLMNOPQRST'])
    expect(safeExport(text)).toBe(text)
  expect(redact('Fehler ' + openai + '!')).toBe('Fehler [Schlüssel entfernt]!')
})
