---
titel: "Offene Punkte"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-2]
---

# Offene Punkte

Verbindlich sind die [Aufgabenliste](../../ki-agenten/FREEBUFF.md) und der [Auftrag Claude 2](../../ki-agenten/AUFTRAG-CLAUDE-2.md). Diese Übersicht zeigt, was dieser Chat offen gelassen hat.

| Punkt | Kennung | Wartet auf |
|---|---|---|
| Geänderte Dateien außerhalb der Liste im Auftrag bestätigen, siehe [Übergabe](../../uebergaben/M08.md#gemeinsame-änderungen) | M08 | Integration |
| **Abnahme auf macOS fehlt**, siehe [Schritte](../../uebergaben/M08.md#fehlende-abnahme-auf-macos) | M08 | Zugang zu einem Mac |
| Offene Leistungsoptimierung D4: Aufgaben mit sehr langem Verlauf speichern langsamer. Vom Nutzer am 30.12.2026 zurückgestellt, siehe [Roadmap](../../planung/ROADMAP.md#offene-leistungsoptimierung--d4-lange-kartenverläufe) | M08 | Bedarf, danach Freigabe einer Migration |
| Wirkungslose Wartestellen in `emergency-ui`, `hostile-ui`, `project-ui` und `queue-ui`, siehe [F15](FEHLER-UND-LOESUNGEN.md) | nicht M08 | Zuständige der Tests |
| Ein Lesevorgang des Graphen mit 50.800 Einträgen blockiert den Hauptprozess bis zu 0,4 s | M08 | Bräuchte WAL oder eine andere Architektur |
| Ein Thread mit 5.000 Nachrichten braucht rund 34 ms je Aktualisierung | M08 | Nicht eingeplant |
| Fenster wächst unter Dauerlast langsam durch nicht zurückgegebene Speicherseiten, siehe [F17](FEHLER-UND-LOESUNGEN.md) | M08 | Chromium, in NEXUS nicht behebbar |

## Nicht geprüft

- Alle Messungen auf macOS. Der [Integrationsbericht](../../reviews/INTEGRATION-2026-12-29.md) belegt für den gemeinsamen Stand Paketläufe auf Windows x64 und macOS x64, aber keine Messung langer Chats.
- Speicherfreigabe nach dem Verlassen eines Chats mit 10.000 Nachrichten über viele Durchläufe. Geprüft sind 30 Durchläufe mit 2.500.
- Echte Netzwechsel, Ruhezustand und die Anbieter-CLIs.

## Zur Dokumentation

- AGENTS.md nennt für die laufende Arbeit nur die Übergabedatei je Kennung. Der Nutzer hat zusätzlich dieses Verzeichnis beauftragt. Die Regel dort anzupassen ist Sache des Integrationsverantwortlichen.
