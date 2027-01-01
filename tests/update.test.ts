import { test, expect } from 'vitest'
import { createHash } from 'node:crypto'
import { mkdtemp, readdir, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { selectUpdate, stage, verifyInstaller, type Candidate } from '../core/update'
import { updateRequest } from '../shared/update'
const hash = createHash('sha256').update('test').digest('hex')
function release(v: string) {
  const name = 'NEXUS-' + v + '-Windows-x64.exe'
  return {
    tag_name: 'v' + v,
    draft: false,
    prerelease: v.includes('beta'),
    assets: [
      {
        name,
        size: 4,
        digest: 'sha256:' + hash,
        state: 'uploaded',
        browser_download_url:
          'https://github.com/umutlocke/NEXUS/releases/download/v' + v + '/' + name,
      },
    ],
  }
}
const input = [
  release('1.0.0-beta.9'),
  release('1.0.0'),
  release('1.0.0-beta.10'),
  { ...release('2.0.0'), draft: true },
]
test('trennt Kanäle und vergleicht numerisch', () => {
  expect(selectUpdate(input, '1.0.0-beta.9', 'beta')).toMatchObject({ version: '1.0.0-beta.10' })
  expect(selectUpdate(input, '1.0.0-beta.10', 'stable')).toMatchObject({ version: '1.0.0' })
  expect(selectUpdate(input, '1.0.0', 'beta')).toBe(false)
  expect(selectUpdate(input, '1.0.0', 'stable')).toBe(false)
  expect(selectUpdate([], '1.0.0', 'stable')).toBe(null)
  expect(selectUpdate([{ ...release('3.0.0'), prerelease: true }], '1.0.0', 'beta')).toBe(null)
})
test('keine fremden Ziele oder Eingaben', () => {
  expect(updateRequest.safeParse({ action: 'install', channel: 'dev' }).success).toBe(false)
  expect(
    updateRequest.safeParse({ action: 'install', channel: 'stable', url: 'file:///x' }).success,
  ).toBe(false)
  for (const diff of [
    { browser_download_url: 'https://example.org/' },
    { digest: null },
    { size: 900000000 },
    { state: 'pending' },
  ]) {
    const r = release('1.0.0')
    Object.assign(r.assets[0], diff)
    expect(() => selectUpdate([r], '0.9.0', 'stable')).toThrow()
  }
})
test('Download begrenzt und verifiziert, Abbruch räumt auf', async () => {
  const base = await mkdtemp(join(tmpdir(), 'nexus-update-'))
  const c = selectUpdate(input, '0.9.0', 'stable') as Candidate
  try {
    for (const data of ['tes', 'oops', 'test!']) {
      await expect(
        stage(c, base, new AbortController().signal, async () => new Response(data)),
      ).rejects.toThrow()
    }
    await expect(
      stage(c, base, AbortSignal.abort(), async () => new Response('test')),
    ).rejects.toThrow()
    expect(await readdir(base)).toEqual([])
    const pkg = await stage(c, base, new AbortController().signal, async () => new Response('test'))
    expect(await readFile(pkg.file, 'utf8')).toBe('test')
    if (process.platform === 'win32')
      await expect(verifyInstaller(pkg.file, c, new AbortController().signal)).rejects.toThrow()
  } finally {
    await rm(base, { recursive: true, force: true })
  }
}, 20000)
