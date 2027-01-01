import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  LOCAL_TIMEOUT_DEFAULTS,
  LOCAL_TIMEOUT_ENVIRONMENT,
  LOCAL_TIMEOUT_LIMITS,
  LocalTimeoutError,
  LocalTimeoutWatchdog,
  localAbortError,
  resolveLocalTimeouts,
} from '../core/local-timeouts'

afterEach(() => {
  vi.useRealTimers()
})

describe('zentrale Zeitlimit-Konfiguration', () => {
  it('hat nachvollziehbare, begrenzte Standardwerte', () => {
    expect(LOCAL_TIMEOUT_DEFAULTS).toEqual({
      discoveryMs: 6_000,
      connectMs: 180_000,
      firstContentMs: 180_000,
      idleMs: 90_000,
      totalMs: 1_800_000,
    })
    expect(LOCAL_TIMEOUT_DEFAULTS.totalMs).toBeLessThan(3_600_000)
    for (const key of Object.keys(
      LOCAL_TIMEOUT_DEFAULTS,
    ) as (keyof typeof LOCAL_TIMEOUT_DEFAULTS)[]) {
      expect(LOCAL_TIMEOUT_DEFAULTS[key]).toBeGreaterThanOrEqual(LOCAL_TIMEOUT_LIMITS[key].min)
      expect(LOCAL_TIMEOUT_DEFAULTS[key]).toBeLessThanOrEqual(LOCAL_TIMEOUT_LIMITS[key].max)
    }
  })

  it('liest gültige Umgebungsvariablen und verwirft ungültige oder unbegrenzte Werte', () => {
    const custom = resolveLocalTimeouts(
      {},
      {
        [LOCAL_TIMEOUT_ENVIRONMENT.discoveryMs]: '1000',
        [LOCAL_TIMEOUT_ENVIRONMENT.connectMs]: ' 120000 ',
        [LOCAL_TIMEOUT_ENVIRONMENT.firstContentMs]: 'abc',
        [LOCAL_TIMEOUT_ENVIRONMENT.idleMs]: '999999999',
        [LOCAL_TIMEOUT_ENVIRONMENT.totalMs]: '0',
      },
    )
    expect(custom).toEqual({
      discoveryMs: 1_000,
      connectMs: 120_000,
      firstContentMs: LOCAL_TIMEOUT_DEFAULTS.firstContentMs,
      idleMs: LOCAL_TIMEOUT_DEFAULTS.idleMs,
      totalMs: LOCAL_TIMEOUT_DEFAULTS.totalMs,
    })
    expect(resolveLocalTimeouts({}, {})).toEqual(LOCAL_TIMEOUT_DEFAULTS)
  })

  it('erlaubt explizite, weiterhin begrenzte Overrides für Tests und Aufrufer', () => {
    expect(resolveLocalTimeouts({ connectMs: 50, idleMs: 80 }, {})).toMatchObject({
      connectMs: 50,
      idleMs: 80,
    })
    expect(() => resolveLocalTimeouts({ totalMs: 0 }, {})).toThrow(RangeError)
    expect(() => resolveLocalTimeouts({ totalMs: 3_600_001 }, {})).toThrow(RangeError)
    expect(() => resolveLocalTimeouts({ idleMs: 1.5 }, {})).toThrow(RangeError)
  })

  it('meldet je Phase einen anderen Fehlertext', () => {
    const messages = (['discovery', 'connect', 'first-content', 'idle', 'total'] as const).map(
      (stage) => new LocalTimeoutError(stage, 90_000),
    )
    expect(new Set(messages.map((error) => error.message)).size).toBe(5)
    expect(messages[1].message).toContain('Verbindungsaufbau')
    expect(messages[2].message).toContain('erste inhaltliche Antwort')
    expect(messages[3].message).toContain('ohne neue Textausgabe')
    expect(messages[4].message).toContain('Gesamtlaufzeit')
    expect(messages[3]).toMatchObject({ name: 'LocalTimeoutError', stage: 'idle', limitMs: 90_000 })
  })
})

describe('Zeitlimit-Watchdog', () => {
  it('trennt Verbindung, erste Antwort, Inaktivität und Gesamtlaufzeit', async () => {
    vi.useFakeTimers()
    const limits = resolveLocalTimeouts(
      { connectMs: 1_000, firstContentMs: 2_000, idleMs: 3_000, totalMs: 20_000 },
      {},
    )
    const outer = new AbortController()
    const watchdog = new LocalTimeoutWatchdog(outer.signal, limits)
    try {
      await vi.advanceTimersByTimeAsync(999)
      expect(watchdog.signal.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(watchdog.signal.aborted).toBe(true)
      expect(watchdog.signal.reason).toMatchObject({ stage: 'connect', limitMs: 1_000 })
      expect(() => watchdog.throwIfStopped()).toThrow('Verbindungsaufbau')
    } finally {
      watchdog.dispose()
    }

    const second = new LocalTimeoutWatchdog(outer.signal, limits)
    try {
      second.restartConnect()
      second.connected()
      await vi.advanceTimersByTimeAsync(1_999)
      expect(second.signal.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(second.signal.reason).toMatchObject({ stage: 'first-content' })
    } finally {
      second.dispose()
    }

    const third = new LocalTimeoutWatchdog(outer.signal, limits)
    try {
      third.connected()
      third.progress()
      await vi.advanceTimersByTimeAsync(2_000)
      third.progress()
      await vi.advanceTimersByTimeAsync(2_999)
      expect(third.signal.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(third.signal.reason).toMatchObject({ stage: 'idle', limitMs: 3_000 })
    } finally {
      third.dispose()
    }

    const fourth = new LocalTimeoutWatchdog(outer.signal, limits)
    try {
      fourth.connected()
      for (let elapsed = 0; elapsed < 19_000; elapsed += 2_000) {
        fourth.progress()
        await vi.advanceTimersByTimeAsync(2_000)
      }
      fourth.progress()
      await vi.advanceTimersByTimeAsync(1)
      expect(fourth.signal.aborted).toBe(true)
      expect(fourth.signal.reason).toMatchObject({ stage: 'total', limitMs: 20_000 })
    } finally {
      fourth.dispose()
    }
    expect(vi.getTimerCount()).toBe(0)
  })

  it('gibt Timer beim Aufräumen und beim äußeren Abbruch frei', async () => {
    vi.useFakeTimers()
    const limits = resolveLocalTimeouts(
      { connectMs: 1_000, firstContentMs: 2_000, idleMs: 3_000, totalMs: 20_000 },
      {},
    )
    const outer = new AbortController()
    const watchdog = new LocalTimeoutWatchdog(outer.signal, limits)
    expect(vi.getTimerCount()).toBe(2)
    watchdog.dispose()
    expect(vi.getTimerCount()).toBe(0)

    const stopped = new LocalTimeoutWatchdog(outer.signal, limits)
    outer.abort('halt')
    expect(vi.getTimerCount()).toBe(0)
    expect(stopped.throwIfStopped).toThrow()
    try {
      stopped.throwIfStopped()
    } catch (error) {
      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).toBe('Durch Notstopp beendet.')
    }
    stopped.dispose()
  })

  it('übersetzt äußere Abbruchgründe unterscheidbar', () => {
    const reason = (value?: string) => {
      const controller = new AbortController()
      controller.abort(value)
      return localAbortError(controller.signal).message
    }
    expect(reason()).toBe('Lokaler Modellaufruf abgebrochen.')
    expect(reason('halt')).toBe('Durch Notstopp beendet.')
    expect(reason('pause')).toBe('Beim Beenden von NEXUS angehalten.')
    expect(reason('zeit')).toBe('Zeitlimit des Auftrags erreicht.')
    const timeout = new AbortController()
    timeout.abort(new LocalTimeoutError('idle', 5_000))
    expect(localAbortError(timeout.signal)).toBe(timeout.signal.reason)
  })
})
