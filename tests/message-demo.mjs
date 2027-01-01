// Invented messages for message-ui.mjs and the screenshots.
export const question = `Kannst du den **Exportfehler** prüfen?

1. Warum bricht der Export bei leeren Listen ab?
2. Wie sieht eine *kleine* Korrektur aus?

Protokoll: https://beispiel.test/protokolle/2027/01/export-fehler-mit-sehr-langer-adresse-und-vielen-parametern?sitzung=0123456789abcdef0123456789abcdef&ansicht=vollstaendig&sortierung=absteigend`
export const answer = `## Ursache

Die Funktion \`summe\` liest den ersten Eintrag, **bevor** sie die Länge prüft. Bei einer leeren Liste entsteht so ein Fehler.

> Der Fehler betrifft nur den Export, gespeicherte Daten sind nicht betroffen.

### Korrektur

\`\`\`js
export function summe(zeilen) {
  if (!zeilen.length) return 0
  return zeilen.reduce((gesamt, zeile) => gesamt + zeile.betrag * (1 + zeile.steuersatz / 100) - (zeile.rabatt ?? 0), 0)
}
\`\`\`

### Geprüfte Fälle

| Fall | Zeilen | Erwartet | Ergebnis | Dauer | Hinweis |
|:---|---:|---:|:---:|---:|---|
| Leere Liste | 0 | 0,00 € | ✓ | 2 ms | Früher Abbruch mit Fehlermeldung |
| Eine Position | 1 | 11,90 € | ✓ | 2 ms | Unverändert |
| Viele Positionen | 5.000 | 48.210,55 € | ✓ | 14 ms | Gerundet wird erst am Ende |

Nächste Schritte:

- [x] Korrektur vorschlagen
- [ ] Test ergänzen
  - leere Liste
  - Liste mit Rabatt
- [ ] Änderung freigeben

Mehr dazu in der [Beschreibung des Exports](https://beispiel.test/export).`
