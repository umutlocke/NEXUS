---
titel: "Chronik"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
aktualisiert: 2026-12-30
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
| ab 22:55 | Auftrag, M08 fortzusetzen. [M08b](Aufgaben/M08b.md), 23:31 gesichert als [[Git-Verlauf/4c2a5820198c]] |
| 23:40 | [M08c](Aufgaben/M08c.md) gesichert, [[Git-Verlauf/b0f62dfc1815]] |
| 23:57 | Zwei Dauerläufe über je 180 Minuten gestartet, mit und ohne Terminalkorrektur |

## 30.12.2026

| Zeit | Ereignis |
|---|---|
| 00:23 | Dauerlauf, Test großer Ordner und Übergabe gesichert, [[Git-Verlauf/cb036582c3bd]]. Zwei Korrekturen außerhalb der eigenen Bereiche als Vorschlag vorgelegt |
| 00:56 | Nach Freigabe durch den Nutzer übernommen, [[Git-Verlauf/a68b1ee76c6d]] |
| 02:57 | Beide Dauerläufe ohne Fehler beendet. Wachstum im Fenster danach als Datenzuwachs belegt |
| gegen 03:30 | `letters-ui` meldet einen Sprung beim Scrollen, siehe [F13](FEHLER-UND-LOESUNGEN.md) |
| 04:03 | Zwischenstand auf Wunsch des Nutzers gesichert und erstmals gepusht, [[Git-Verlauf/4708d362a5fd]]. PC heruntergefahren |
| 18:23 | Fortsetzung. Scrollkorrektur mit 6 Gegenproben und 12 Läufen belegt |
| bis 19:20 | Volle Testreihe und Windows-Paket geprüft. Git-Push-Tests scheitern auch auf dem unveränderten Hauptstand, siehe [F9](FEHLER-UND-LOESUNGEN.md). M08d unter Windows abgeschlossen |
| ab 20:20 | Auftrag M08e. Stand mit M07 zusammengeführt, [[Git-Verlauf/eeebc277a41a]]. 481 Tests bestanden |
| 20:30 bis 20:50 | Alter und gemeinsamer Stand in drei Runden verglichen, siehe [M08e](Aufgaben/M08e.md) |
| danach | Neue Messung der Warteschlange deckt wirkungslose Wartestellen auf, siehe [F15](FEHLER-UND-LOESUNGEN.md). Seitenleiste beschleunigt, [[Git-Verlauf/ff756cdc74c0]] |
| 21:09 bis 22:09 | Dauerlauf über 60 Minuten mit vier gleichzeitigen Aufträgen, ohne Fehler |
| danach | Wachstum des Fensters untersucht, siehe [F17](FEHLER-UND-LOESUNGEN.md). K04 aus `main` übernommen, 497 Tests bestanden |
| danach | Der Nutzer stellt D4 zurück. J10 aus `main` übernommen, [[Git-Verlauf/21b44f983e50]], 503 Tests bestanden. Übergabe an NEXUS 1 vorbereitet |

Die Commits von 18:10 bis 19:27 gingen nach der damaligen Regel direkt nach `main`. Seit der Integration am 29.12.2026 pusht dieser Chat nur noch auf den eigenen Aufgabenbranch.

## Zwischenstände, die nicht auf GitHub liegen

Vor dem Push wurden eigene, noch nicht veröffentlichte Commits auf den neuen Stand von `main` gesetzt. Dadurch entstanden Vorläufer mit anderer ID: 90a74a8 (M08a), 157c426, 3031323 und a45de3f (D1b), 7aa447a und e516dbf (Dokumentation zu D1b). Sie sind durch die oben genannten Commits ersetzt.
