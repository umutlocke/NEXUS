---
titel: "Chronik"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-2]
---

# Chronik

Zeiten in Ortszeit. Commit-Zeiten stammen aus Git, die übrigen aus dem lokalen Verlauf.

## 29.12.2026

| Zeit | Ereignis |
|---|---|
| 17:35 | Abzweigung vom Hauptchat mit Auftrag [M08a](Aufgaben/M08a.md). Eigener Worktree ab [[Git-Verlauf/b94a94f7c1bf]] |
| 17:39 | Tests für Datenmengen und Abbrüche laufen. Beginn der Tests im Electron-Fenster |
| 17:41 bis 17:57 | Fenstertest hängt. Ursache war der Test selbst, siehe [F1 und F2](FEHLER-UND-LOESUNGEN.md) |
| 18:10 | M04a und M04b sind neu auf `main`. Tests auf [[Git-Verlauf/72ec82b91412]] gesetzt und dort neu gemessen. Commit [[Git-Verlauf/c34264357126]] |
| 18:19 | Bericht mit den Befunden D1 bis D5 veröffentlicht, [[Git-Verlauf/7889220c3e7b]]. 323 Tests bestanden. M08a beendet |
| 18:21 | Auftrag „D1 beheben“, kurz darauf erweitert um Nachladen, UI-Aktualisierungen, Datenbank und Speicher |
| 18:30 | [D1a](Aufgaben/D1a.md) veröffentlicht, [[Git-Verlauf/957e81669d5f]]. 328 Tests bestanden |
| 18:32 bis 18:36 | Neuer Test `letters-ui` findet übersprungene Nachrichten beim Scrollen. Behoben |
| 18:36 bis 18:56 | Vergleich alt gegen neu. Messverfahren dreimal korrigiert, siehe [F6](FEHLER-UND-LOESUNGEN.md). Auftragsliste der Seitenleiste als zweite Ursache gefunden |
| 18:56 | [D1b](Aufgaben/D1b.md) lokal gesichert und auf M05 ([[Git-Verlauf/973d79916e31]]) gesetzt. 339 Tests bestanden |
| 19:15 | Auf M06 ([[Git-Verlauf/30a831ec7e5c]]) gesetzt, 358 Tests bestanden. Der erste Push stoppt richtig, weil `main` wieder weiter ist |
| 19:27 | Auf [[Git-Verlauf/b829de9c5fa3]] gesetzt und veröffentlicht: [[Git-Verlauf/85fa43fcd224]] und [[Git-Verlauf/4828aea7a40c]]. Der letzte Testlauf davor hatte Fehler, siehe [F8](FEHLER-UND-LOESUNGEN.md) |
| 19:29 | Zwei volle Wiederholungen mit je 358 Tests bestanden. D1 und D2 abgeschlossen |
| 22:39 | Integration durch einen anderen Chat, [[Git-Verlauf/1b2f06a08466]]. Alle fünf Commits sind enthalten. Der Branch `claude/m08-performance` ist zugewiesen |
| 22:42 | Auftrag zu dieser Dokumentation, dauerhaft für die weitere Arbeit |
| 22:50 | Prüfung vor dem Push: Build bestanden, einzelne Git-Tests überschreiten das Zeitlimit, siehe [F9](FEHLER-UND-LOESUNGEN.md). Dokumentation mit diesem Vermerk auf `claude/m08-performance` veröffentlicht, [[Git-Verlauf/6633a026d492]] |

Die Commits von 18:10 bis 19:27 gingen nach der damaligen Regel direkt nach `main`. Seit der Integration pusht dieser Chat nur noch auf den eigenen Aufgabenbranch.

## Zwischenstände, die nicht auf GitHub liegen

Vor dem Push wurden eigene, noch nicht veröffentlichte Commits auf den neuen Stand von `main` gesetzt. Dadurch entstanden Vorläufer mit anderer ID: 90a74a8 (M08a), 157c426, 3031323 und a45de3f (D1b), 7aa447a und e516dbf (Dokumentation zu D1b). Sie sind durch die oben genannten Commits ersetzt.
