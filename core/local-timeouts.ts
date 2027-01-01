/**
 * Central time limits for local model calls (Ollama and LM Studio).
 *
 * Phases:
 * - connect: from starting the call until HTTP response headers arrive. Ollama and LM Studio can
 *   withhold headers while a model is loaded, so this keeps the previous 180 s startup allowance.
 * - first-content: from response headers until the first non-empty answer text.
 * - idle: during streaming, reset only by new non-empty answer text, never by keep-alives.
 * - total: absolute upper bound from the start of the call.
 *
 * The queue still applies its own job limit (60 s to 3600 s, default 3600 s) on top.
 */
export type LocalTimeoutConfig = {
  discoveryMs: number
  connectMs: number
  firstContentMs: number
  idleMs: number
  totalMs: number
}

export type LocalTimeoutStage = 'discovery' | 'connect' | 'first-content' | 'idle' | 'total'
type ActivePhase = Exclude<LocalTimeoutStage, 'discovery'>

export const LOCAL_TIMEOUT_DEFAULTS: Readonly<LocalTimeoutConfig> = Object.freeze({
  discoveryMs: 6_000,
  connectMs: 180_000,
  firstContentMs: 180_000,
  idleMs: 90_000,
  totalMs: 1_800_000,
})

export const LOCAL_TIMEOUT_LIMITS = {
  discoveryMs: { min: 500, max: 60_000 },
  connectMs: { min: 1_000, max: 900_000 },
  firstContentMs: { min: 1_000, max: 900_000 },
  idleMs: { min: 1_000, max: 600_000 },
  totalMs: { min: 60_000, max: 3_600_000 },
} as const

export const LOCAL_TIMEOUT_ENVIRONMENT = {
  discoveryMs: 'NEXUS_LOCAL_DISCOVERY_TIMEOUT_MS',
  connectMs: 'NEXUS_LOCAL_CONNECT_TIMEOUT_MS',
  firstContentMs: 'NEXUS_LOCAL_FIRST_CONTENT_TIMEOUT_MS',
  idleMs: 'NEXUS_LOCAL_IDLE_TIMEOUT_MS',
  totalMs: 'NEXUS_LOCAL_TOTAL_TIMEOUT_MS',
} as const

const keys = Object.keys(LOCAL_TIMEOUT_DEFAULTS) as (keyof LocalTimeoutConfig)[]

const duration = (ms: number) => {
  if (ms < 1000) return ms + ' ms'
  const seconds = ms / 1000
  return (Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1).replace('.', ',')) + ' s'
}

function timeoutMessage(stage: LocalTimeoutStage, ms: number) {
  const value = duration(ms)
  switch (stage) {
    case 'discovery':
      return 'Der lokale Modellkatalog hat nicht innerhalb von ' + value + ' geantwortet.'
    case 'connect':
      return (
        'Verbindungsaufbau zum lokalen Modell-Dienst: Zeitlimit von ' + value + ' überschritten.'
      )
    case 'first-content':
      return 'Keine erste inhaltliche Antwort vom lokalen Modell innerhalb von ' + value + '.'
    case 'idle':
      return 'Antwort des lokalen Modells blieb ' + value + ' ohne neue Textausgabe.'
    case 'total':
      return 'Maximale Gesamtlaufzeit des lokalen Modellaufrufs von ' + value + ' erreicht.'
  }
}

/** Distinct timeout errors; each phase has its own message and code. */
export class LocalTimeoutError extends Error {
  constructor(
    readonly stage: LocalTimeoutStage,
    readonly limitMs: number,
  ) {
    super(timeoutMessage(stage, limitMs))
    this.name = 'LocalTimeoutError'
  }
}

/**
 * Central resolution of the local time limits.
 * Environment values outside the documented limits or with invalid numbers fall back to defaults.
 * Explicit overrides are for in-process configuration and tests; values above the hard maximum or
 * non-positive values are rejected so no phase can become unlimited.
 */
export function resolveLocalTimeouts(
  overrides: Partial<LocalTimeoutConfig> = {},
  env: NodeJS.ProcessEnv = process.env,
): LocalTimeoutConfig {
  const resolved: LocalTimeoutConfig = { ...LOCAL_TIMEOUT_DEFAULTS }
  for (const key of keys) {
    const raw = env[LOCAL_TIMEOUT_ENVIRONMENT[key]]
    if (raw === undefined) continue
    const text = raw.trim()
    if (!/^\d+$/.test(text)) continue
    const value = Number(text)
    const { min, max } = LOCAL_TIMEOUT_LIMITS[key]
    if (Number.isSafeInteger(value) && value >= min && value <= max) resolved[key] = value
  }
  for (const key of keys) {
    const value = overrides[key]
    if (value === undefined) continue
    if (!Number.isSafeInteger(value) || value < 1 || value > LOCAL_TIMEOUT_LIMITS[key].max)
      throw new RangeError('Ungültiges Zeitlimit für ' + key + '.')
    resolved[key] = value
  }
  return resolved
}

/** Maps an already aborted signal to a clear German error without losing timeout reasons. */
export function localAbortError(signal: AbortSignal): Error {
  const reason: unknown = signal.reason
  if (reason instanceof LocalTimeoutError) return reason
  if (reason === 'halt') return Error('Durch Notstopp beendet.')
  if (reason === 'pause') return Error('Beim Beenden von NEXUS angehalten.')
  if (reason === 'zeit') return Error('Zeitlimit des Auftrags erreicht.')
  if (reason instanceof Error) {
    if (reason.name === 'TimeoutError')
      return Error('Zeitlimit des lokalen Modellaufrufs erreicht.')
    if (reason.name === 'AbortError') return Error('Lokaler Modellaufruf abgebrochen.')
    return reason
  }
  return Error('Lokaler Modellaufruf abgebrochen.')
}

/**
 * Owns the phase timers and the controller that aborts the fetch/stream on a timeout.
 * The outer signal (manual stop, queue limit, emergency stop) is combined but never replaced.
 * dispose() clears all timers and removes the listener on the outer signal.
 */
export class LocalTimeoutWatchdog {
  readonly controller = new AbortController()
  readonly signal: AbortSignal
  private phaseTimer?: ReturnType<typeof setTimeout>
  private totalTimer?: ReturnType<typeof setTimeout>
  private phase?: ActivePhase
  private failure?: LocalTimeoutError
  private closed = false
  private readonly onOuterAbort: () => void

  constructor(
    private readonly outer: AbortSignal,
    private readonly limits: Pick<
      LocalTimeoutConfig,
      'connectMs' | 'firstContentMs' | 'idleMs' | 'totalMs'
    >,
  ) {
    this.signal = AbortSignal.any([outer, this.controller.signal])
    this.onOuterAbort = () => this.clearTimers()
    outer.addEventListener('abort', this.onOuterAbort, { once: true })
    if (!outer.aborted) {
      this.totalTimer = setTimeout(() => this.expire('total', limits.totalMs), limits.totalMs)
      this.arm('connect', limits.connectMs)
    }
  }

  /** Starts a fresh connection budget for the next HTTP request (after model discovery). */
  restartConnect() {
    if (!this.closed && !this.failure && !this.outer.aborted)
      this.arm('connect', this.limits.connectMs)
  }

  /** Called once response headers have arrived; waits for the first substantive answer text. */
  connected() {
    if (!this.closed && !this.failure && !this.outer.aborted && this.phase === 'connect')
      this.arm('first-content', this.limits.firstContentMs)
  }

  /** Called only for non-empty answer text. Resets the inactivity timer and starts it after headers. */
  progress() {
    if (this.closed || this.failure || this.outer.aborted) return
    if (this.phase === 'first-content' || this.phase === 'idle')
      this.arm('idle', this.limits.idleMs)
  }

  /** Throws the outer abort or internal timeout reason if the call must stop. */
  throwIfStopped() {
    if (this.outer.aborted) throw localAbortError(this.outer)
    if (this.failure) throw this.failure
  }

  dispose() {
    if (this.closed) return
    this.closed = true
    this.clearTimers()
    this.outer.removeEventListener('abort', this.onOuterAbort)
  }

  private arm(stage: ActivePhase, ms: number) {
    if (this.phaseTimer) clearTimeout(this.phaseTimer)
    this.phase = stage
    this.phaseTimer = setTimeout(() => this.expire(stage, ms), ms)
  }

  private expire(stage: ActivePhase, ms: number) {
    if (this.closed || this.failure || this.outer.aborted) return
    const error = new LocalTimeoutError(stage, ms)
    this.failure = error
    this.clearTimers()
    this.phase = undefined
    this.controller.abort(error)
  }

  private clearTimers() {
    if (this.phaseTimer) {
      clearTimeout(this.phaseTimer)
      this.phaseTimer = undefined
    }
    if (this.totalTimer) {
      clearTimeout(this.totalTimer)
      this.totalTimer = undefined
    }
  }
}
