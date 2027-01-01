---
titel: "Fork-Ursprung"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-2]
---

# Fork-Ursprung

| | |
|---|---|
| Name | NEXUS 2, in der Koordination „Claude 2“ |
| Plattform | Claude Code in der Claude-Desktop-App unter Windows |
| Hauptchat | NEXUS 1 ([[NEXUS-Chats/Claude-32db231e-c2d\|NEXUS 1]]), begonnen am 28.12.2026 |
| Abzweigung | 29.12.2026, 17:35 Uhr, vom Nutzer ausgelöst |
| Anlass | M08a sollte parallel laufen, während der Hauptchat gerade M04 begonnen hatte |
| Ausgangscommit | [[Git-Verlauf/b94a94f7c1bf]] (M03c), `origin/main` beim Anlegen des Branches |
| Erster Branch | `claude/m08a-stabilitaet`, nur lokal. Die Commits gingen direkt nach `main` |
| Heutiger Branch | `claude/m08-performance`, beginnt bei [[Git-Verlauf/1b2f06a08466]] |

## Ursprünglicher Auftrag

Ausschließlich M08a, die erste Teilphase von M08: Belastungstests mit künstlichen Daten, Messung von Speicher und Ladezeiten, simulierte Verbindungsabbrüche und Neustarts, Bericht mit Auffälligkeiten. Vorgaben waren ein eigener Worktree, möglichst nur Testdateien und Dokumentation, keine Migration, keine Modellaufrufe und kein Force-Push.

## Übernommener Projektstand

M03 (Profilsicherung) war in `main`. M04 hatte der Hauptchat gerade begonnen, dieser Chat hat daran nicht gearbeitet.

Die gemeinsame Vorgeschichte gehört zum Hauptchat: N01 (Freigabematrix) mit Folgeaufgaben, S1, S2, Q3, eine Live-Prüfung und M03. Diese Arbeiten sind hier nicht dokumentiert. Verweise: [Freigabematrix](../../reviews/FREIGABEMATRIX.md), [Umsetzung](../../entwicklung/UMSETZUNG.md).

## Abhängigkeiten bei der Abzweigung

| Agent | Damalige Arbeit laut Auftrag |
|---|---|
| Claude 1 (NEXUS 1) | M04 |
| Freebuff | J07 und J08 |
| Codex | K-Reihe |

Claude 3 (NEXUS 3) arbeitete später an den GitHub-Actions-Fehlern. Die seit dem Abend geltende Aufteilung steht in der [Koordination](../../ki-agenten/KOORDINATION.md).

## Quellen und fehlender Kontext

- Grundlage sind Git, der Stabilitätsbericht, der lokale Verlauf dieses Chats und eine Zusammenfassung. Der Arbeitskontext wurde während der Arbeit zweimal zusammengefasst.
- Wo eine Einzelheit nicht belegt ist, steht das an der Stelle.
- Der Hauptchat hatte beim Schreiben noch kein Verzeichnis auf GitHub. Ein Verweis dorthin fehlt deshalb.
