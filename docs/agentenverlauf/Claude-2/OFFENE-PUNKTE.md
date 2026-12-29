---
titel: "Offene Punkte"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-2]
---

# Offene Punkte

Verbindlich sind die [Aufgabenliste](../../ki-agenten/FREEBUFF.md) und der [Auftrag Claude 2](../../ki-agenten/AUFTRAG-CLAUDE-2.md). Diese Übersicht zeigt, was dieser Chat offen gelassen hat.

| Punkt | Kennung | Wartet auf |
|---|---|---|
| Leitstand und Graph belegen den Hauptprozess bei vielen Daten 111 und 138 ms (D3) | M08b | Start durch den Nutzer |
| Missverständlicher „Versionskonflikt“ nach verlorener Serverantwort (D5) | M08c | Start durch den Nutzer |
| Mehrstündiger Lauf mit Terminals, Klonen und Git unter Last | M08d | Absprache, weil er andere Messungen stört |
| Abschlussmessung | M08e | M07 |
| Aufgaben mit sehr langem Verlauf speichern langsamer (D4) | M08 | M07, braucht eine Migration |
| Seitenleiste zeichnet sehr viele Aufträge weiterhin vollständig, wenn sich einer ändert | M08 | L01 |
| Ein Thread mit 5.000 Nachrichten braucht rund 34 ms je Aktualisierung | M08 | Nicht eingeplant |
| Git-Tests überschreiten auf dem Hauptstand das Zeitlimit, siehe [F9](FEHLER-UND-LOESUNGEN.md) | nicht M08 | Claude 3 oder Freebuff 1 |

## Nicht geprüft

- Leistung und Bedienung von D1 auf macOS und im gepackten Programm. Der [Integrationsbericht](../../reviews/INTEGRATION-2026-12-29.md) belegt für den gemeinsamen Stand Paketläufe auf Windows x64 und macOS x64, aber keine Messung langer Chats.
- Speicherfreigabe nach dem Verlassen eines Chats mit 10.000 Nachrichten über viele Durchläufe. Geprüft sind 30 Durchläufe mit 2.500.
- Echte Netzwechsel, Ruhezustand und die Anbieter-CLIs.

## Zur Dokumentation

- `docs/uebergaben/M08.md` gibt es noch nicht. Die Datei entsteht mit der ersten Teilphase auf `claude/m08-performance`.
- AGENTS.md nennt für die laufende Arbeit nur die Übergabedatei je Kennung. Der Nutzer hat zusätzlich dieses Verzeichnis beauftragt. Die Regel dort anzupassen ist Sache des Integrationsverantwortlichen.
