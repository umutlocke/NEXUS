import { expect, it, vi } from 'vitest'
import { locateCli } from '../core/cli-location'

const store = 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_1.2.3.0_x64__2p2nqsd0c76g0'
const inStore = store + '\\app\\resources\\codex.exe'

// Alle Zugriffe auf Dateien und Pakete sind simuliert.
function host(files: string[], options: { windows?: boolean; env?: NodeJS.ProcessEnv } = {}) {
  const windows = options.windows ?? true
  return {
    windows,
    env: options.env ?? {},
    home: windows ? 'C:\\Users\\test' : '/Users/test',
    isFile: (file: string) => files.includes(file),
    installedPackages: vi.fn(async () => [store]),
  }
}

it('findet Codex im Store-Paket und fragt bei jeder Prüfung neu', async () => {
  const system = host([inStore])
  expect(await locateCli('codex', '.', undefined, system)).toBe(inStore)
  const updated = store.replace('1.2.3.0', '1.3.0.0')
  system.isFile = (file) => file.startsWith(updated)
  system.installedPackages.mockResolvedValue([updated])
  expect(await locateCli('codex', '.', undefined, system)).toBe(
    updated + '\\app\\resources\\codex.exe',
  )
})

it('bevorzugt die neue Registrierung, wenn der geerbte Store-Pfad noch existiert', async () => {
  const updated = store.replace('1.2.3.0', '1.4.0.0')
  const next = updated + '\\app\\resources\\codex.exe'
  const system = host([inStore, next], { env: { PATH: store + '\\app\\resources' } })
  system.installedPackages.mockResolvedValue([updated])
  expect(await locateCli('codex', '.', undefined, system)).toBe(next)
  system.installedPackages.mockResolvedValue([])
  expect(await locateCli('codex', '.', undefined, system)).toBe(inStore)
})

it('bevorzugt die Variable und danach den Suchpfad vor dem Store-Paket', async () => {
  const onPath = 'D:\\bin\\codex.exe'
  const variable = host([onPath, inStore], {
    env: { NEXUS_CODEX: 'D:\\eigene\\codex.exe', PATH: 'D:\\bin' },
  })
  expect(await locateCli('codex', '.', undefined, variable)).toBe('D:\\eigene\\codex.exe')
  const path = host([onPath, inStore], { env: { NEXUS_CODEX: 'codex.exe', PATH: 'D:\\bin' } })
  expect(await locateCli('codex', '.', undefined, path)).toBe(onPath)
  expect(variable.installedPackages).not.toHaveBeenCalled()
  expect(path.installedPackages).not.toHaveBeenCalled()
})

it.each([
  'C:\\Apps\\Fremd.Codex_1.2.3.0_x64__2p2nqsd0c76g0',
  'C:\\Apps\\OpenAI.Codex_1.2.3.0_x64__fremd',
  '\\\\server\\share\\OpenAI.Codex_1.2.3.0_x64__2p2nqsd0c76g0',
  '',
])('verwirft den unerwarteten Paketordner „%s“', async (dir) => {
  const system = host([dir + '\\app\\resources\\codex.exe', 'app\\resources\\codex.exe'])
  system.installedPackages.mockResolvedValue([dir])
  expect(await locateCli('codex', '.', undefined, system)).toBeUndefined()
})

it('fragt Store-Pakete nur unter Windows und nur für Codex ab', async () => {
  const claude = host([inStore])
  expect(await locateCli('claude', '.', undefined, claude)).toBeUndefined()
  const mac = host(['/opt/homebrew/bin/codex'], { windows: false, env: { PATH: '/usr/bin' } })
  expect(await locateCli('codex', '.', undefined, mac)).toBe('/opt/homebrew/bin/codex')
  expect(claude.installedPackages).not.toHaveBeenCalled()
  expect(mac.installedPackages).not.toHaveBeenCalled()
})

it('liefert nach einem Stopp während der Paketabfrage keinen Pfad', async () => {
  const stop = new AbortController()
  const system = host([inStore])
  system.installedPackages.mockImplementation(async () => {
    stop.abort(new Error('Benutzer-Stopp'))
    return [store]
  })
  await expect(locateCli('codex', '.', stop.signal, system)).rejects.toThrow('Benutzer-Stopp')
})
