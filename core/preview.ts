import type { Provider } from '../shared/api'

// JSONL packets may be split across arbitrary stdout chunks. Only complete text events
// are suitable for display. Final validation is independent of this transient preview.
export class Preview {
  private remainder = ''
  private text = ''
  constructor(
    private provider: Provider,
    private publish: (text: string) => void,
  ) {}
  push(chunk: string) {
    const lines = (this.remainder + chunk).split('\n')
    this.remainder = lines.pop() ?? ''
    const previous = this.text
    for (const line of lines) {
      try {
        const item = JSON.parse(line)
        if (this.provider === 'claude' && item.type === 'stream_event') {
          const event = item.event
          if (
            event?.type === 'content_block_delta' &&
            event.delta?.type === 'text_delta' &&
            typeof event.delta.text === 'string'
          ) {
            this.text = (this.text + event.delta.text).slice(0, 48000)
          }
        }
        if (
          this.provider === 'codex' &&
          ['item.updated', 'item.completed'].includes(item.type) &&
          item.item?.type === 'agent_message' &&
          typeof item.item.text === 'string'
        ) {
          this.text = item.item.text.slice(0, 48000)
        }
      } catch {
        /* Malformed lines never enter the preview. */
      }
    }
    if (this.text !== previous) this.publish(this.text)
  }
}
