import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile, stat } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { processes, terminate } from './processes'

// Google gemini-api-cli v0.8.0, extracted files from verified release archives.
const pins: Record<string, string> = {
  'win32-x64': '7E7E573CBA9E772962D80EB762924266B91C8B8E44433F0C3CE50ADB4C1A5FA7',
  'darwin-arm64': '4B66EED6755C9B3072D960D2799EDF3FF13F41523BF1D19D9C02465F676BA90C',
  'darwin-x64': '4C51F67013818D8D241E913FEC1E7B98802B021DE9E9277CBCE2AC935F27690B',
}
const name = process.platform === 'win32' ? 'gemini-api.exe' : 'gemini-api'
export async function binary(file = join(homedir(), '.nexus', 'bin', name)) {
  try {
    const s = await stat(file)
    if (s.isFile() && s.size < 150000000) {
      const bytes = await readFile(file)
      if (
        createHash('sha256').update(bytes).digest('hex').toUpperCase() ===
        pins[process.platform + '-' + process.arch]
      )
        return bytes
    }
  } catch {}
  throw Error('Geprüfte Gemini API CLI 0.8.0 fehlt unter ~/.nexus/bin/' + name)
}
export function isolated(dir: string, key: string) {
  return {
    HOME: dir,
    USERPROFILE: dir,
    APPDATA: dir,
    LOCALAPPDATA: dir,
    XDG_CONFIG_HOME: dir,
    TEMP: dir,
    TMP: dir,
    TMPDIR: dir,
    SystemRoot: process.env.SystemRoot,
    GEMINI_API_KEY: key,
  }
}
export function result(data: string, key: string) {
  const r = JSON.parse(data)
  if (r.status !== 'completed' || r.error || !Array.isArray(r.steps)) throw Error()
  let text = ''
  for (const step of r.steps) {
    if (step.type === 'thought') continue
    if (step.type !== 'model_output' || !Array.isArray(step.content)) throw Error()
    for (const c of step.content) {
      if (c.type !== 'text' || typeof c.text !== 'string') throw Error()
      text += c.text
    }
  }
  if (!text.trim() || text.length > 1000000 || text.includes(key)) throw Error()
  const n = r.usage?.total_tokens
  return { text, tokens: Number.isSafeInteger(n) && n >= 0 ? n : undefined }
}
export async function runGemini(
  model: string,
  prompt: string,
  key: string,
  signal: AbortSignal,
  preview = false,
) {
  signal.throwIfAborted()
  const bytes = await binary()
  const dir = await mkdtemp(join(tmpdir(), 'nexus-gemini-'))
  try {
    const exe = join(dir, name)
    await writeFile(exe, bytes, { mode: 0o700, flag: 'wx' })
    signal.throwIfAborted()
    return await new Promise<string>((resolve, reject) => {
      const child = processes.spawn(
        exe,
        [
          'generate',
          '--stdin',
          '--no-interactive',
          '--store=false',
          '--stream=false',
          '--output-format',
          'json',
          '--model',
          model,
          ...(preview ? ['--dry-run'] : []),
        ],
        {
          cwd: dir,
          env: isolated(dir, key),
          windowsHide: true,
          detached: process.platform !== 'win32',
          stdio: ['pipe', 'pipe', 'ignore'],
        },
      )
      let failed = false,
        size = 0
      const chunks: Buffer[] = []
      const stop = () => {
        if (!failed) {
          failed = true
          terminate(child)
        }
      }
      signal.addEventListener('abort', stop, { once: true })
      child.once('error', () => {
        failed = true
      })
      child.stdin!.on('error', stop)
      child.stdout!.on('error', stop)
      child.stdout!.on('data', (b: Buffer) => {
        if ((size += b.length) > 4000000) stop()
        else chunks.push(b)
      })
      child.once('close', (code) => {
        signal.removeEventListener('abort', stop)
        if (failed || signal.aborted || code !== 0) reject(Error())
        else resolve(Buffer.concat(chunks).toString())
      })
      child.stdin!.end(prompt)
    })
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}
