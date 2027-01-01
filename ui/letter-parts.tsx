import { PinOff } from 'lucide-react'
import type { Letter, Member, Pinned } from '../shared/chat'
import { labels } from '../shared/models'
import { excerpt } from './markdown'

const short = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
const exact = new Intl.DateTimeFormat('de-DE', { dateStyle: 'full', timeStyle: 'long' })
const day = new Intl.DateTimeFormat('de-DE', { dateStyle: 'full' })
export const dayOf = (at: number) => day.format(at)

/** Short time, with weekday, seconds and time zone as tooltip. */
export const When = ({ at }: { at: number }) => (
  <time dateTime={new Date(at).toISOString()} title={exact.format(at)}>
    {short.format(at)}
  </time>
)
/**
 * Tells who wrote a letter apart from the chosen name. A profile may be called "Du" or "Freebuff",
 * so its origin stands beside the name.
 */
export function origin(m: Pick<Letter, 'sender' | 'kind' | 'model'>, members: Member[]) {
  if (m.sender === 'user') return m.kind === 'external' ? 'Extern, von dir eingefügt' : ''
  const member = members.find((a) => a.id === m.sender)
  return ['Profil', member && labels[member.provider], m.model].filter(Boolean).join(' · ')
}

export function Pins({
  list,
  show,
  release,
}: {
  list: Pinned[]
  show: (id: string) => void
  release: (id: string) => void
}) {
  return (
    <ul className="pinList" aria-label="Angeheftete Nachrichten">
      {list.map((m) => (
        <li key={m.id}>
          <button className="pinShow" onClick={() => show(m.id)}>
            <small>
              <b>{m.name}</b> · <When at={m.created} />
            </small>
            <span>{excerpt(m.body, 110)}</span>
          </button>
          <button
            title="Nachricht lösen"
            aria-label={'Nachricht von ' + m.name + ' lösen'}
            onClick={() => release(m.id)}
          >
            <PinOff />
          </button>
        </li>
      ))}
      {!list.length && <li>Hefte eine Nachricht über das Nadelsymbol in ihrer Kopfzeile an.</li>}
      <li className="pinHint">
        Angeheftete Nachrichten stehen auch unter „Ergebnisse“ als gespeichert. Ihr Chat bleibt beim
        Aufräumen alter Verläufe erhalten.
      </li>
    </ul>
  )
}
