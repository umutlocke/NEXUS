---
titel: "Offene Punkte von Claude-1"
typ: offene-punkte
agent: Claude-1
chat: NEXUS 1
kennungen: [A02, A05, J08, J09, M07, OB02]
status: offen
von: 2026-12-28
bis: 2026-12-30
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-1]
---

# Offene Punkte von Claude-1

Zurück zum [Index](INDEX.md). Verbindlicher Status in der [Aufgabenliste](../../ki-agenten/FREEBUFF.md). Hier stehen nur Punkte, die aus diesem Chat bekannt sind.

## Fehlende Nachweise

| Punkt | Betrifft | Nächster Schritt |
|---|---|---|
| M07 auf macOS, im gepackten Programm und mit mehreren echten Modellen zugleich | [M07](Aufgaben/M07.md) | Nach der Integration prüfen, echte Aufrufe nur mit Freigabe |
| Bedienung auf macOS: Schlüsselbund, Notstopp, Sicherung, Obsidian | M03 bis M06, OB01 | Auf einem Mac prüfen |
| Echte Modellaufrufe mit gesperrten Codex-Werkzeugen (A02) | [N01](Aufgaben/N01.md) | Nur mit Freigabe, sechs kurze Aufrufe |
| Notstopp während echter Modellaufrufe | [M05](Aufgaben/M05.md) | Zusammen mit A02 |
| Voller Datenträger, entzogene Schreibrechte, Absturz beim Schreiben (A05) | [M03](Aufgaben/M03.md) | Störfälle simulieren |
| Push und Abruf mit einem echten Git-Server aus NEXUS | J06, J07 | Test-Repository verwenden |
| Schlüsselspeicher und Notstopp im gepackten Programm | M04, M05 | Paket bauen und bedienen |

**Erledigt:** macOS arm64 seit J07 und Obsidian. Lauf 27 in GitHub Actions bestand nach Angabe von NEXUS 2 und NEXUS 3 auf allen drei Plattformen.

## Abhängigkeiten

| Punkt | Wartet auf |
|---|---|
| J09 Worktrees | Abgestimmter Entwurf, siehe [Übergabe](Uebergaben/J09-GIT-GRENZEN.md) |
| Einreihen neuer Direktaufträge und Chatnachrichten in der Oberfläche | L01, siehe [Übergabedatei](../../uebergaben/M07.md#übergaben) |
| Kostenpflichtige API in Chat und Board | Prüfung von `paidModels` nach Integration von K03 |
| Endgültige Schemanummer | Integration. M07 und L01 verwenden beide 5 |
| J08 Konflikte | Prüfung und Integration. Der Branch `freebuff/j08-konflikte` liegt inzwischen auf GitHub |
| `codex/obsidian-chats` | Prüfung und Integration. Der Branch entstand nach der Gesamtintegration: [6d0fdfb](https://github.com/umutlocke/NEXUS/commit/6d0fdfbf4dc0e9c725a3ec5ce100796b17b088f6) · [[Git-Verlauf/6d0fdfbf4dc0]] |
| Installierte Kopie des Vault-Abgleichs | Hat die Sperre für Vaults im Git-Ordner noch nicht. Skripte aus `main` von Hand übernehmen |

## Entscheidungen der Verantwortlichen

- Sollen Projekte mit Git LFS eine Freigabe je Projekt erhalten?
- [Schutzregeln für `main`](../../entwicklung/BRANCH-STRATEGIE.md#empfohlene-schutzregeln-für-main) einrichten?
- Meint „gleichzeitig sichtbar“ im Zielbild auch gleichzeitiges Arbeiten von Codex und Claude Code?
- Wer übernimmt OB02 bis OB09?

## Ideen und Erweiterungen

Geplant und mit Kriterien erfasst sind [OB02 bis OB09](../../ki-agenten/FREEBUFF.md#obsidian-als-projektgedächtnis): Meldungen beim Abgleich, gemeinsame Protokolle, lokale semantische Suche, kontrollierter Lese- und Schreibzugriff, Verknüpfungen, Synchronisierung, Schutz und Wiederherstellung.

Diese Dokumentation kann als erste Quelle für OB03 dienen, da Kennungen, Commits und Status in den Metadaten stehen.
