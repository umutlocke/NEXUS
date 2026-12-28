import { afterEach, expect, it, vi } from 'vitest'
import { Providers } from '../core/providers'

afterEach(() => {
  vi.unstubAllEnvs()
})

it('bricht bereits die laufende CLI-Prüfung ab und startet kein Modell', async () => {
  // Node ersetzt ausschließlich in diesem Test die CLI. --version läuft als echter Prozess.
  vi.stubEnv('NEXUS_CODEX', process.execPath)
  const providers = new Providers(process.cwd())
  const probe = vi.spyOn(providers, 'probeCli')
  const stop = new AbortController()
  const run = providers.invoke('codex', 'Test', stop.signal, vi.fn())
  stop.abort(new Error('Benutzer-Stopp'))
  await expect(run).rejects.toThrow('Benutzer-Stopp')
  expect(probe).toHaveBeenCalledWith('codex', stop.signal)
}, 8000)

it('bewahrt den Abbruchgrund schon vor der Suche nach der CLI', async () => {
  const signal = AbortSignal.abort(new Error('Zeitbudget verbraucht'))
  await expect(new Providers(process.cwd()).probe('claude', signal)).rejects.toThrow(
    'Zeitbudget verbraucht',
  )
})
