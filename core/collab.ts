import { landed, snapshot, unconfirmed, type Access, type Space } from '../shared/collab'
export async function exchange(input: Access): Promise<Space> {
  const { action } = input.command
  const response = await fetch(new URL('/v1/team', input.origin), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + input.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(input.command),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  }).catch(() => {
    if (action !== 'read') throw Error(unconfirmed)
    throw Error('Teamserver nicht erreichbar. Adresse und Verbindung prüfen.')
  })
  if (!response.ok) {
    await response.body?.cancel()
    // A repeated change is refused, although its first attempt was stored without an answer.
    if (action !== 'read' && [409, 507].includes(response.status)) {
      const space = await exchange({ ...input, command: { action: 'read' } }).catch(() => null)
      if (space && landed(space, input.command)) return space
    }
    throw Error(
      (
        {
          401: 'Zugang ungültig oder widerrufen.',
          403: 'Keine Berechtigung.',
          409: 'Versionskonflikt. Bitte aktuellen Stand vergleichen.',
          422: 'Ungültige Zuweisung.',
          429: 'Zu viele Anfragen. Bitte in einer Minute erneut abgleichen.',
          507: 'Arbeitsbereich voll.',
        } as Record<number, string>
      )[response.status] || 'Teamserver meldet einen Fehler.',
    )
  }
  if (!response.body) throw Error('Antwort fehlt.')
  const reader = response.body.getReader()
  const chunks: Buffer[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 10000000) throw Error('Antwort zu groß.')
      chunks.push(Buffer.from(value))
    }
    const result = snapshot.parse(JSON.parse(Buffer.concat(chunks).toString()))
    if (new Set(result.items.map((item) => item.id)).size !== result.items.length) throw Error()
    return result
  } catch {
    throw Error(action === 'read' ? 'Ungültige Teamdaten.' : unconfirmed)
  } finally {
    await reader.cancel().catch(() => {})
  }
}
