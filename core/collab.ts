import { snapshot, type Access } from '../shared/collab'
export async function exchange(input: Access) {
  const response = await fetch(new URL('/v1/team', input.origin), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + input.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(input.command),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  }).catch(() => {
    throw Error('Teamserver nicht erreichbar. Adresse und Verbindung prüfen.')
  })
  if (!response.ok) {
    await response.body?.cancel()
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
    throw Error('Ungültige Teamdaten.')
  } finally {
    await reader.cancel().catch(() => {})
  }
}
