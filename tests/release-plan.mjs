import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { plan, collect } from '../scripts/nexus-release.mjs'
test('nur eindeutige NEXUS-Versionen und identische Tags', () => {
  assert.equal(plan('1.0.0', 'v1.0.0').beta, false)
  assert.equal(plan('1.0.0-beta.7', 'v1.0.0-beta.7').beta, true)
  for (const v of ['01.0.0', '0.9.0-beta.01', 'latest', '2.3.4-rc.1', '2.3.4/other', '1.2.3;exit'])
    assert.throws(() => plan(v, 'v' + v))
  assert.throws(() => plan('0.9.0', 'v0.9.1'))
})
test('drei Zielpakete, feste SHA-256-Reihenfolge und kein Beifang', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nexus-plan-'))
  try {
    const r = plan('1.0.1', 'v1.0.1')
    await assert.rejects(collect(dir, r))
    for (const file of r.names) await writeFile(join(dir, file), 'abc')
    assert.equal(
      await collect(dir, r),
      r.names
        .map((n) => 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  ' + n + '\n')
        .join(''),
    )
    await writeFile(join(dir, 'secret'), 'x')
    await assert.rejects(collect(dir, r))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
