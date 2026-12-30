const known: [RegExp, string][] = [
  [
    /ENOSPC|disk is full/i,
    'Der Datenträger ist voll. Speicherplatz freigeben und erneut versuchen.',
  ],
  [
    /EACCES|EPERM/,
    'Zugriff verweigert. Prüfe, ob die Datei schreibgeschützt oder in einem anderen Programm geöffnet ist.',
  ],
  [/EBUSY/, 'Die Datei wird gerade verwendet. Anderes Programm schließen und erneut versuchen.'],
  [/ENOENT/, 'Datei oder Ordner nicht gefunden. Vielleicht wurde der Eintrag verschoben.'],
  [
    /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed/i,
    'Keine Verbindung. Internet oder lokalen Dienst prüfen und erneut versuchen.',
  ],
  [/database is locked|SQLITE_BUSY/i, 'Die Datenbank ist gerade beschäftigt. Kurz warten.'],
  [
    /^Ungültige Eingabe · /,
    'NEXUS hat die Eingabe nicht angenommen. Pflichtfelder und Länge prüfen.',
  ],
  [/^Ungültiger Aufruf$/, 'Der Aufruf wurde abgelehnt. Ansicht neu öffnen.'],
]
/** Removes the wrapping of Electron and explains system codes. Texts of NEXUS stay as they are. */
export function plain(e: unknown): string {
  const text = String(e).split('Error: ').pop()!.trim()
  const hint = known.find(([pattern]) => pattern.test(text))
  if (!hint) return text.replace(/^Error$/, '') || 'Unbekannter Fehler. Bitte erneut versuchen.'
  // The field or code helps when the problem is reported.
  const detail = text.replace(/^Ungültige Eingabe · /, 'Feld ').split(/[:,]/)[0]
  return hint[1] + (detail.length <= 40 ? ' (' + detail + ')' : '')
}
