import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { redact, slot as slotName, slots, type SecretState, type Slot } from '../shared/secrets'

/** System key store. Windows uses DPAPI, macOS the keychain. */
export type Vault = {
  available(): Promise<boolean>
  encrypt(text: string): Promise<Buffer>
  decrypt(data: Buffer): Promise<string>
}
const formats: Record<Slot, RegExp> = {
  openai: /^sk-(?!ant-)[\w-]{20,400}$/,
  anthropic: /^sk-ant-[\w-]{20,400}$/,
}
const content = z.strictObject({ slot: slotName, id: z.uuid(), key: z.string() })

export class Secrets {
  constructor(
    private db: DatabaseSync,
    private dir: string,
    private vault: Vault,
  ) {}
  private row(slot: Slot) {
    const row = this.db.prepare('SELECT id,saved FROM secret_refs WHERE slot=?').get(slot)
    return row && { id: String(row.id), saved: Number(row.saved) }
  }
  private file(id: string) {
    return join(this.dir, id + '.bin')
  }
  /** Removes encrypted files without a reference, including those of an interrupted change. */
  private sweep() {
    if (!existsSync(this.dir)) return
    const used = new Set(
      this.db
        .prepare('SELECT id FROM secret_refs')
        .all()
        .map((r) => r.id + '.bin'),
    )
    for (const name of readdirSync(this.dir))
      if (name.endsWith('.bin') && !used.has(name)) rmSync(join(this.dir, name), { force: true })
  }
  async list(): Promise<SecretState[]> {
    const available = await this.vault.available()
    return slotName.options.map((slot) => {
      const row = this.row(slot)
      const state = !available
        ? 'gesperrt'
        : !row
          ? 'leer'
          : existsSync(this.file(row.id))
            ? 'hinterlegt'
            : 'fehlt'
      return { slot, state, saved: row?.saved ?? null }
    })
  }
  /** Checks the format without repeating the input in the error. */
  async check(slot: Slot, key: string) {
    if (!formats[slot].test(key))
      throw Error('Das ist kein Schlüssel für ' + slots[slot] + '. Schlüssel erneut kopieren.')
    if (!(await this.vault.available()))
      throw Error('Der Schlüsselspeicher des Systems ist gesperrt.')
  }
  async save(slot: Slot, key: string) {
    await this.check(slot, key)
    const id = randomUUID()
    const data = await this.vault.encrypt(JSON.stringify({ slot, id, key }))
    // No await from here on. A parallel sweep would remove the new file.
    mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    writeFileSync(this.file(id), data, { mode: 0o600, flag: 'wx', flush: true })
    this.db
      .prepare('INSERT OR REPLACE INTO secret_refs(slot,id,saved) VALUES(?,?,?)')
      .run(slot, id, Date.now())
    this.sweep()
  }
  remove(slot: Slot) {
    this.db.prepare('DELETE FROM secret_refs WHERE slot=?').run(slot)
    this.sweep()
  }
  private async read(slot: Slot) {
    const name = slots[slot]
    if (!(await this.vault.available()))
      throw Error(name + ' startet nicht. Der Schlüsselspeicher des Systems ist gesperrt.')
    const row = this.row(slot)
    if (!row) throw Error(name + ' startet nicht. Es ist kein Schlüssel hinterlegt.')
    try {
      const data = content.parse(
        JSON.parse(await this.vault.decrypt(readFileSync(this.file(row.id)))),
      )
      if (data.slot !== slot || data.id !== row.id) throw Error()
      return data.key
    } catch {
      throw Error(name + ' startet nicht. Der Schlüssel ist nicht lesbar. Bitte neu hinterlegen.')
    }
  }
  /**
   * The only way for an adapter to reach a key. `work` runs with a readable key or not at all.
   * Errors leave without the key and without their original cause.
   */
  async use<T>(slot: Slot, work: (key: string) => Promise<T>): Promise<T> {
    const key = await this.read(slot)
    try {
      return await work(key)
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Unbekannter Fehler.'
      const safe = Error(redact(text.replaceAll(key, '[Schlüssel entfernt]')))
      if (error instanceof Error) safe.name = error.name
      throw safe
    }
  }
}
export function setupSecrets(db: DatabaseSync) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS secret_refs(slot TEXT PRIMARY KEY,id TEXT UNIQUE NOT NULL,saved INTEGER NOT NULL)',
  )
}
