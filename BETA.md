# Gemeinsame Beta von NEXUS

Ziel ist ein nachvollziehbarer Test auf zwei Rechnern. Jeder verwendet sein eigenes lokales Profil. Die Anwendung synchronisiert weder SQLite noch CLI-Konten über GitHub. Testet mit künstlichen Daten und sichert vor einem Versionswechsel bei geschlossener App den lokalen Profilordner.

## Automatischer Durchlauf für Entwickler

Im Projektordner in einer externen PowerShell bei geschlossener App ausführen. Unter macOS für die ersten Befehle `npm` verwenden.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
node tests/beta-run.mjs
```

Der letzte Befehl startet Electron in einem neuen temporären Profil mit Testadaptern. Er prüft Direktauftrag, Weitergabe des Entwurfs, Stopp eines echten lokalen Testprozesses, Fehleranzeige, neuen Auftrag und Neustart. Nach dem Stopp darf im betroffenen Auftrag nur die Benutzernachricht stehen. Der Neustart darf weder neue Aufträge erzeugen noch bestehende Nachrichten ändern.

## Separate Live-Prüfung mit Kontingent

Nur bei ausdrücklicher Freigabe des Kontoinhabers einmal `node tests/beta-run.mjs --use-quota` ausführen. Vorher beide CLIs separat anmelden. Bis zu vier Modellaufrufe je Durchlauf sind möglich. Codex rechnet eine Testaufgabe, anschließend erstellt Codex einen Entwurf, Claude prüft ihn und ein weiterer Claude-Aufruf wird während der Textausgabe gestoppt. Auch ein gestoppter Aufruf kann Kontingent verbrauchen. Keine automatischen Wiederholungen. Der simulierte Ausfall gehört ausschließlich zum lokalen Lauf.

Eine fehlende Vorschau oder eine zu schnelle vollständige Antwort gilt als offene Abbruchprüfung. Keine Anmeldedaten, Prompts, Rohantworten oder Konsolenprotokolle in Issues oder Commits übernehmen.
