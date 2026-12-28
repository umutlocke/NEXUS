import type { Provider } from '../shared/api'
import type { Usage } from '../shared/tasks'
import { failureCause } from './cli-contract'

const count = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

// Decode each JSONL record once. Only the unfinished line, preview, answer and counters survive.
export class CliOutput {
  private remainder = ''
  private text = ''
  private candidate?: string
  private answer?: string
  private failed = false
  private invalid = false
  private started = false
  private blank = false
  private reading: Usage = {}
  // Nur zur Einordnung im Speicher, wird nie angezeigt oder gespeichert.
  problem = ''

  constructor(
    private provider: Provider,
    private publish?: (text: string) => void,
  ) {}

  push(chunk: string) {
    const input = this.remainder + chunk
    const previous = this.text
    let start = 0
    for (let end = input.indexOf('\n'); end !== -1; end = input.indexOf('\n', start)) {
      this.line(input.slice(start, end))
      start = end + 1
    }
    this.remainder = input.slice(start)
    if (this.text !== previous) this.publish?.(this.text)
  }

  private line(line: string) {
    // Match trimming the whole stream: blank lines inside JSONL are invalid.
    if (!line.trim()) {
      if (this.started) this.blank = true
      return
    }
    if (this.blank) this.invalid = true
    try {
      const row = JSON.parse(this.started ? line : line.trimStart())
      this.started = true
      const claude = this.provider === 'claude'
      if (row?.type === (claude ? 'result' : 'turn.completed')) {
        const u = row.usage
        const parts = [u?.input_tokens, u?.output_tokens]
        if (claude) parts.push(u?.cache_creation_input_tokens ?? 0, u?.cache_read_input_tokens ?? 0)
        const usd = row.total_cost_usd
        this.reading = {
          tokens: parts.every(count) ? parts.reduce((a, b) => a + b, 0) : undefined,
          usd: claude && Number.isFinite(usd) && usd >= 0 ? usd : undefined,
        }
      }
      if (claude) {
        if (row?.type === 'result') {
          this.answer =
            row.subtype === 'success' && !row.is_error && typeof row.result === 'string'
              ? row.result
              : undefined
          if (this.answer === undefined) this.note(row.result)
        }
        const event = row?.event
        if (
          this.publish &&
          row?.type === 'stream_event' &&
          event?.type === 'content_block_delta' &&
          event.delta?.type === 'text_delta' &&
          typeof event.delta.text === 'string'
        )
          this.text += event.delta.text.slice(0, 48000 - this.text.length)
      } else {
        const message = row?.item?.type === 'agent_message'
        if (row?.type === 'error') this.note(row.message)
        if (row?.type === 'turn.failed') this.note(row.error?.message)
        if (
          this.publish &&
          message &&
          ['item.updated', 'item.completed'].includes(row.type) &&
          typeof row.item.text === 'string'
        )
          this.text = row.item.text.slice(0, 48000)
        // The first complete Codex turn is final, even if later diagnostics are malformed.
        if (this.answer !== undefined || this.failed) return
        if (row === null || row.type === 'turn.failed' || this.invalid) this.failed = true
        if (row?.type === 'item.completed' && message)
          this.candidate = typeof row.item.text === 'string' ? row.item.text : undefined
        if (row?.type === 'turn.completed') this.answer = this.candidate
      }
    } catch {
      this.invalid = true
    }
  }

  private note(message: unknown) {
    if (typeof message === 'string') this.problem = message.slice(0, 4000)
  }

  finish(report?: (u: Usage) => void) {
    const reading = this.usage()
    report?.(reading)
    if (this.answer === undefined || this.failed || (this.provider === 'claude' && this.invalid))
      throw Error(
        'Keine vollständige Textantwort. ' +
          (failureCause(this.problem) ?? 'CLI-Version und Anmeldung prüfen.'),
      )
    return this.answer
  }

  usage(): Usage {
    if (this.remainder) this.line(this.remainder)
    this.remainder = ''
    return this.invalid ? {} : this.reading
  }
}

export { CliOutput as Preview }
