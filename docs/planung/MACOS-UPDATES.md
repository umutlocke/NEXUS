# Direkte Updates unter macOS · Konzept

Stand vom 01.01.2027. Vorschlag zu N05, nichts davon ist umgesetzt. Auf dem Mac öffnet NEXUS heute nur die Downloadseite.

## Empfehlung

In zwei Stufen vorgehen. Stufe 1 braucht keinen neuen Dienst und keine neue Abhängigkeit. Stufe 2 erst angehen, wenn sich Stufe 1 mit zwei signierten Versionen bewährt hat.

| | Stufe 1 · Geprüfter Download | Stufe 2 · Installation in der App |
|---|---|---|
| Ablauf | NEXUS lädt das DMG, prüft und öffnet es. Der Nutzer zieht die App selbst in „Programme“. | NEXUS ersetzt sich nach Zustimmung selbst und startet neu. |
| Technik | `selectUpdate` und `stage` aus `core/update.ts` mit Mac-Dateinamen | `autoUpdater` von Electron, darunter Squirrel.Mac |
| Paket | DMG wie bisher | zusätzlich ZIP je Architektur |
| Risiko | gering, die alte App bleibt bis zum Ersetzen stehen | höher, das laufende Programm wird ersetzt |

## Voraussetzungen

- Developer-ID-Zertifikat und Notarisierung (N03). Ohne gültige Signatur funktioniert `autoUpdater` unter macOS nicht.
- Veröffentlichte, signierte Releases (N04).
- Getrennte Pakete für Apple Silicon und Intel. Maßgeblich ist die Architektur des Macs, nicht nur die der laufenden App: Unter Rosetta meldet sich die Intel-Version als x64.

## Prüfungen vor dem Öffnen oder Ersetzen

Dieselbe Reihenfolge wie unter Windows. Jede Abweichung beendet den Vorgang und löscht den Download.

1. Genau ein Paket mit erwartetem Namen und erwarteter Größe, SHA-256 von GitHub.
2. Die laufende App ist selbst gültig signiert und nicht nur ad hoc.
3. `codesign --verify --deep --strict` für die neue App.
4. Gleiche Team-ID und gleiche Kennung `de.umutlocke.nexus` wie die laufende App, als feste Anforderung an `codesign` übergeben, nicht als Textvergleich.
5. `spctl --assess` und `xcrun stapler validate` oder eine gleichwertige Prüfung. `stapler` gehört zu den Entwicklerwerkzeugen und fehlt auf normalen Macs.
6. Version im Paket entspricht dem Release und ist neuer.

Ein Wechsel der Team-ID verlangt eine Neuinstallation von Hand. Ein erneuertes Zertifikat desselben Teams bleibt gültig.

## Ablauf und Rückweg

- Rückfrage, Sperre bei laufender Arbeit, Sicherung des Profils und Notstopp unverändert aus `update-app` übernehmen.
- Die App muss unter „Programme“ liegen und beschreibbar sein. Läuft sie direkt aus dem DMG oder einem von macOS verschobenen, schreibgeschützten Pfad, nur die Downloadseite anbieten.
- Rückweg: vorige signierte Version erneut installieren und die Sicherung in einen neuen Ordner wiederherstellen.

## Abnahme

Je auf Intel und Apple Silicon mit einem Testprofil: Update zwischen zwei signierten Versionen, verändertes Paket, fremde Team-ID, falsche Architektur, Abbruch in jeder Phase, Start aus dem DMG, fehlende Schreibrechte, Wiederherstellung der Sicherung.

## Offene Entscheidungen

- Wer stellt Apple-Zugang und Team-ID bereit?
- Reicht Stufe 1 für die Beta? Empfehlung: ja.
- Für Stufe 2: eigene Update-Beschreibung als Datei im Release oder ein fremder Update-Dienst. Empfehlung: eigene Datei, damit kein weiterer Dienst dazukommt.
