import { it, expect, vi } from 'vitest'
import { History } from '../core/history'
import { Harness } from '../core/harness'
import { fields } from '../shared/memory'
import { terminalAction, request } from '../shared/api'
it('verteilt Vorschauen ohne erneuten Abruf aller Modelle und Verläufe', async () => {
  const db = new History(':memory:')
  const full = vi.fn(),
    preview = vi.fn()
  try {
    const h = new Harness(
      db,
      async (_p, _q, _s, publish) => {
        for (let i = 0; i < 500; i++) publish('Teil ' + i)
        await new Promise((resolve) => setTimeout(resolve, 130))
        return 'Fertig'
      },
      full,
      () => true,
      preview,
    )
    h.start({ mode: 'direct', prompt: 'Start', author: 'codex' }, () => true)
    await vi.waitFor(() => expect(h.active).toBeNull())
    expect(full).toHaveBeenCalledTimes(2)
    expect(preview).toHaveBeenCalledTimes(1)
    expect(preview).toHaveBeenCalledWith('Teil 499')
  } finally {
    db.close()
  }
})
it('verhindert Umgehung der Archivregeln und Import fremder Rechte', () => {
  const db = new History(':memory:')
  try {
    const a = db.memory.edit({ type: 'save', form: { title: 'A', body: 'Text', visible: true } })!
    const base = { id: a.id, version: 1 }
    const dump = JSON.parse(db.memory.exportFile([base]))
    dump.items[0].visible = true
    expect(() => db.memory.importFile(JSON.stringify(dump))).toThrow()
    const archived = db.memory.edit({ type: 'save', base, form: { ...fields(a), archived: true } })!
    expect(archived.visible).toBe(false)
    expect(db.graph().points.some((p) => p.kind === 'Wissen')).toBe(false)
  } finally {
    db.close()
  }
})
it('lehnt zusätzliche IPC-Parameter und doppelte Wissensverweise ab', () => {
  const id = 'aa109f75-02a6-42ea-bc1a-094362b80a75'
  expect(terminalAction.safeParse({ type: 'open', shell: 'Bash', cwd: 'extern', id }).success).toBe(
    false,
  )
  const ref = { id, version: 1, summary: true }
  expect(
    request.safeParse({ prompt: 'Frage', mode: 'direct', author: 'codex', knowledge: [ref, ref] })
      .success,
  ).toBe(false)
})
