import { z } from 'zod'
export const slot = z.enum(['openai', 'anthropic'])
export type Slot = z.infer<typeof slot>
export const slots: Record<Slot, string> = { openai: 'OpenAI API', anthropic: 'Anthropic API' }
/** The renderer sees only this. No key, no part of a key and no reference. */
export type SecretState = {
  slot: Slot
  state: 'leer' | 'hinterlegt' | 'gesperrt' | 'fehlt'
  saved: number | null
}

// The look ahead is limited, otherwise a crafted text could block the app.
const known =
  /(?<![A-Za-z0-9])(?:sk-(?=[\w-]{0,100}\d)(?=[\w-]{0,100}[A-Z])[\w-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|xox[abprs]-[\w-]{20,})|-----BEGIN [A-Z ]*PRIVATE KEY-----/g
export const redact = (text: string) => text.replace(known, '[Schlüssel entfernt]')
/** Every export passes through here. It finds common key formats, not every secret. */
export function safeExport(text: string) {
  if (redact(text) !== text)
    throw Error(
      'Nicht übertragen. Der Inhalt enthält vermutlich einen Zugangsschlüssel. Bitte entfernen und erneut versuchen.',
    )
  return text
}
