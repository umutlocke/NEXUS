// Timing of one streamed answer and load of the whole computer. Reads only, changes no setting.
import { spawn } from 'node:child_process'
import { cpus, freemem, totalmem } from 'node:os'

const gib = 1024 ** 3
export const round = (value, digits = 1) =>
  Number.isFinite(value) ? Number(value.toFixed(digits)) : null
export const median = (values) => {
  const list = values.filter(Number.isFinite).sort((a, b) => a - b)
  const middle = list.length >> 1
  return list.length
    ? list.length % 2
      ? list[middle]
      : (list[middle - 1] + list[middle]) / 2
    : null
}

/** Time limits of NEXUS per phase, kept equal to `core/local-timeouts.ts` by a test. */
export const nexusLimits = {
  connectMs: 180_000,
  firstContentMs: 180_000,
  idleMs: 90_000,
  totalMs: 1_800_000,
}
/** Phases in which NEXUS would have stopped this call. */
export const exceeded = (phases) =>
  Object.keys(nexusLimits).filter((key) => phases[key] > nexusLimits[key])

/** Same endpoint as NEXUS. Fixed sampling and a token limit keep runs comparable. */
export async function ask(origin, model, prompt, signal, maxTokens = 4000) {
  const start = performance.now()
  const result = { start, end: start, text: '', error: null, cut: false }
  let first, firstText, usage, finish, headers, firstVisible, lastVisible
  let pause = 0
  try {
    const response = await fetch(origin + '/v1/chat/completions', {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: true,
        stream_options: { include_usage: true },
        temperature: 0,
        seed: 1,
        max_tokens: maxTokens,
        messages: [{ role: 'user', content: prompt }],
      }),
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw Error('HTTP ' + response.status)
    }
    headers = performance.now()
    const decoder = new TextDecoder()
    let buffer = '',
      complete = false
    for await (const chunk of response.body) {
      const now = performance.now()
      buffer += decoder.decode(chunk, { stream: true })
      if (buffer.length > 2_000_000) throw Error('Datenstrom zu groß')
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const raw = line.slice(5).trim()
        if (raw === '[DONE]') {
          complete = true
          continue
        }
        const event = JSON.parse(raw)
        if (event.error) throw Error('Fehlermeldung des Dienstes')
        const choice = event.choices?.[0]
        const text = choice?.delta?.content
        if (text || choice?.delta?.reasoning_content || choice?.delta?.reasoning) {
          first ??= now
          result.end = now
        }
        if (text) {
          firstText ??= now
          result.text += text
          // NEXUS counts neither thinking nor blank text as progress.
          if (text.trim()) {
            firstVisible ??= now
            pause = Math.max(pause, now - (lastVisible ?? now))
            lastVisible = now
          }
        }
        finish = choice?.finish_reason ?? finish
        usage = event.usage ?? usage
      }
    }
    result.cut = finish === 'length'
    if (result.cut) throw Error('Antwort am Tokenlimit gekürzt')
    if (!complete || finish !== 'stop') throw Error('Antwort unvollständig')
    if (!result.text.trim()) throw Error('Kein sichtbarer Text')
  } catch (error) {
    result.error = signal.aborted
      ? 'Abgebrochen: ' + (signal.reason?.message ?? 'Stopp')
      : error.message
    result.end = Math.max(result.end, performance.now())
  }
  const tokens = usage?.completion_tokens
  // A phase that was still open when the call ended counts up to that moment.
  const closed = performance.now()
  const phases = {
    connectMs: round((headers ?? closed) - start, 0),
    firstContentMs: headers === undefined ? null : round((firstVisible ?? closed) - headers, 0),
    idleMs: lastVisible === undefined ? null : round(Math.max(pause, closed - lastVisible), 0),
    totalMs: round(closed - start, 0),
  }
  return {
    ...result,
    first: first ?? null,
    phases,
    firstTokenMs: first === undefined ? null : round(first - start, 0),
    firstTextMs: firstText === undefined ? null : round(firstText - start, 0),
    totalMs: round(result.end - start, 0),
    promptTokens: usage?.prompt_tokens ?? null,
    outputTokens: tokens ?? null,
    reasoningTokens: usage?.completion_tokens_details?.reasoning_tokens ?? null,
    // The first token belongs to the waiting time. An interrupted answer has no reliable rate.
    tokensPerSecond:
      !result.error && tokens > 1 && result.end - first > 0
        ? round(((tokens - 1) * 1000) / (result.end - first), 2)
        : null,
  }
}

function cpuTimes() {
  let idle = 0,
    total = 0
  for (const { times } of cpus()) {
    idle += times.idle
    total += Object.values(times).reduce((a, b) => a + b, 0)
  }
  return { idle, total }
}
function lines(command, args, use) {
  const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
  let buffer = ''
  child.stdout.on('data', (part) => {
    const all = (buffer + part).split('\n')
    buffer = all.pop()
    for (const line of all) use(line.trim())
  })
  child.on('error', () => {})
  return child
}

/** Collects one sample every half second until `stop`. Missing tools leave the values empty. */
export function monitor() {
  const samples = [],
    children = []
  let gpu = {},
    display = null,
    commitFree = null,
    before = cpuTimes()
  children.push(
    lines(
      'nvidia-smi',
      [
        '--query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu',
        '--format=csv,noheader,nounits',
        '-lms',
        '500',
      ],
      (line) => {
        const [load, used, total, heat] = line.split(',').map((v) => Number.parseFloat(v))
        gpu = { at: performance.now(), load, used: used / 1024, total: total / 1024, heat }
      },
    ),
  )
  if (process.platform === 'win32')
    children.push(
      lines(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Add-Type -Namespace N -Name S -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int s);'
          while ($true) { $s = 0; [void][N.S]::SHQueryUserNotificationState([ref]$s); $c = (Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory; [Console]::Out.WriteLine("$s $c"); [Console]::Out.Flush(); Start-Sleep 3 }`,
        ],
        (line) => {
          const [state, free] = line.split(' ')
          display = Number(state)
          commitFree = free ? Number(free) / 1024 ** 2 : null
        },
      ),
    )
  const timer = setInterval(() => {
    const now = cpuTimes()
    const total = now.total - before.total
    const fresh = performance.now() - gpu.at < 3000
    samples.push({
      at: performance.now(),
      cpu: total ? 100 * (1 - (now.idle - before.idle) / total) : null,
      ram: (totalmem() - freemem()) / gib,
      ramFree: freemem() / gib,
      // Windows refuses new memory once RAM plus page file are promised, even with free RAM.
      commitFree,
      gpu: fresh ? gpu.load : null,
      vram: fresh ? gpu.used : null,
      vramFree: fresh ? gpu.total - gpu.used : null,
      heat: fresh ? gpu.heat : null,
      // 2 full screen, 3 Direct3D full screen, 4 presentation
      fullscreen: display === null ? null : [2, 3, 4].includes(display),
    })
    before = now
  }, 500)
  return {
    samples,
    stop() {
      clearInterval(timer)
      for (const child of children) child.kill()
    },
  }
}
export function load(samples, from = -Infinity, to = Infinity) {
  const part = samples.filter((s) => s.at >= from && s.at <= to)
  const of = (key) => part.map((s) => s[key]).filter(Number.isFinite)
  const mean = (key) => round(of(key).reduce((a, b) => a + b, 0) / of(key).length)
  const top = (key) => (of(key).length ? round(Math.max(...of(key))) : null)
  const low = (key) => (of(key).length ? round(Math.min(...of(key))) : null)
  return {
    samples: part.length,
    cpuMean: mean('cpu'),
    cpuMax: top('cpu'),
    gpuMean: mean('gpu'),
    gpuMax: top('gpu'),
    ramMax: top('ram'),
    ramFreeMin: low('ramFree'),
    commitFreeMin: low('commitFree'),
    vramMax: top('vram'),
    vramFreeMin: low('vramFree'),
    heatMax: top('heat'),
  }
}
/** Reason to keep the computer free, or nothing. Unknown counts as busy. */
export function busy(samples) {
  const last = samples.slice(-6)
  if (last.length < 6) return 'Auslastung noch nicht erfasst'
  if (last.at(-1).fullscreen === null) return 'Vollbildanzeige nicht erkennbar'
  if (last.at(-1).fullscreen) return 'Ein Spiel oder Vollbildprogramm ist aktiv'
  const risk = danger(samples)
  if (risk) return risk
  const gpu = last.map((s) => s.gpu)
  if (gpu.some((v) => !Number.isFinite(v))) return 'Grafikkarte nicht messbar'
  if (median(gpu) > 25) return 'Die Grafikkarte ist bereits ausgelastet'
  if (median(last.map((s) => s.cpu)) > 40) return 'Der Prozessor ist bereits ausgelastet'
}
/** Reason to stop a running test. Three samples in a row avoid stops caused by a single spike. */
export function danger(samples) {
  const last = samples.slice(-3)
  if (last.length < 3) return
  if (last.at(-1).fullscreen) return 'Ein Spiel oder Vollbildprogramm wurde gestartet'
  if (last.every((s) => s.ramFree < 1.5)) return 'Weniger als 1,5 GiB Arbeitsspeicher frei'
  if (last.every((s) => Number.isFinite(s.commitFree) && s.commitFree < 1.5))
    return 'Windows kann weniger als 1,5 GiB Speicher zusagen'
  if (last.every((s) => s.heat >= 86)) return 'Grafikkarte ab 86 Grad'
}
