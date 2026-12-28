import { it, expect } from 'vitest'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync, readFileSync, appendFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { createTeamServer, setup } from '../core/team-server'
import { exchange } from '../core/collab'
import { saveTeam, verifyTeam, restoreTeam, rotate } from '../core/team-maintenance'
async function serve(dir: string) {
  const server = createTeamServer(dir)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error()
  const origin = 'http://127.0.0.1:' + address.port
  return {
    origin,
    read: (token: string) => exchange({ origin, token, command: { action: 'read' } }),
    stop: async () => {
      const stopped = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await stopped
    },
  }
}
it('begrenzt auch Anfragen ohne Schlüssel und isoliert verschiedene Proxy-Adressen', async () => {
  const root = mkdtempSync(join(tmpdir(), 'nexus-limit-'))
  const dir = join(root, 'active')
  setup(dir, 'Team', [{ name: 'Ada', role: 'Inhaber' }])
  const server = await serve(dir)
  try {
    const post = async (ip: string) => {
      const response = await fetch(server.origin + '/v1/team', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
        body: '{}',
      })
      await response.text()
      return response.status
    }
    for (let i = 0; i < 120; i++) expect(await post('192.0.2.1')).toBe(401)
    expect(await post('192.0.2.1')).toBe(429)
    expect(await post('192.0.2.2')).toBe(401)
  } finally {
    await server.stop()
    rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  }
}, 20000)
it('sichert laufenden Teamserver, erneuert Zugänge und stellt getrennt wieder her', async () => {
  const root = mkdtempSync(join(tmpdir(), 'nexus-backup-'))
  const dir = join(root, 'active'),
    saved = join(root, 'saved'),
    copy = join(root, 'copy')
  const [key] = setup(dir, 'Werkstatt', [{ name: 'Ada', role: 'Inhaber' }])
  const a = await serve(dir)
  try {
    expect(await (await fetch(a.origin + '/healthz')).json()).toEqual({ ok: true })
    await exchange({
      origin: a.origin,
      token: key,
      command: { action: 'post', text: 'Beispiel', id: randomUUID() },
    })
    await saveTeam(dir, saved)
    expect(readdirSync(saved).sort()).toEqual(['manifest.json', 'team.sqlite'])
    expect(JSON.stringify(verifyTeam(saved))).not.toContain('digest')
    const path = join(root, 'new.key')
    rotate(dir, 'Ada', path)
    await expect(a.read(key)).rejects.toThrow(/widerrufen/)
    const fresh = readFileSync(path, 'utf8')
    expect((await a.read(fresh)).messages).toHaveLength(1)
    expect(() => rotate(dir, 'Ada', path)).toThrow()
    expect(() => restoreTeam(saved, dir)).toThrow()
    restoreTeam(saved, copy)
    const b = await serve(copy)
    try {
      await expect(b.read(key)).rejects.toThrow(/widerrufen/)
      expect(
        (await b.read(readFileSync(join(copy, 'nexus-access-1.key'), 'utf8'))).messages[0].text,
      ).toBe('Beispiel')
    } finally {
      await b.stop()
    }
    appendFileSync(join(saved, 'team.sqlite'), 'defekt')
    const bad = join(root, 'bad')
    expect(() => restoreTeam(saved, bad)).toThrow(/Prüfsumme/)
    expect(existsSync(bad)).toBe(false)
    expect((await a.read(fresh)).messages).toHaveLength(1)
  } finally {
    await a.stop()
    rmSync(root, { recursive: true, force: true, maxRetries: 5 })
  }
}, 20000)
