---
titel: "Claude 3 · Arbeitsverlauf"
typ: index
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: [M04b, M05, J06]
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-3]
---

# Claude 3 · Arbeitsverlauf

Claude 3 ist der Chat „NEXUS 3“, eine Abzweigung des Hauptchats [NEXUS 1](../Claude-1/INDEX.md). Hier steht nur die eigene Arbeit seit der Abzweigung am 29.12.2026 um 19:01 Uhr. Alle Uhrzeiten sind MEZ.

| Dokument | Inhalt |
|---|---|
| [Ursprung](FORK-URSPRUNG.md) | Hauptchat, Zeitpunkt, übernommener Stand, Branches |
| [Chronik](CHRONIK.md) | Ablauf mit Commits |
| [Entscheidungen](ENTSCHEIDUNGEN.md) | Begründungen und verworfene Wege |
| [Fehler und Lösungen](FEHLER-UND-LOESUNGEN.md) | Ursachen, Korrekturen und eigene Irrtümer |
| [Offene Punkte](OFFENE-PUNKTE.md) | Was fehlt oder nicht geprüft ist |

## Aufgaben

| Kennung | Aufgabe | Stand |
|---|---|---|
| [M04b](Aufgaben/M04b.md) | Löschtest unter Windows | In `main`, in Actions bestätigt |
| [M05](Aufgaben/M05.md) | Übrig gebliebene Prozesse auf macOS erkennen | In `main`, auf macOS Intel und Apple Silicon bestätigt |
| [LOCAL-AI-BENCHMARK](Aufgaben/LOCAL-AI-BENCHMARK.md) | Lokale KI-Leistungsprüfung | Benchmark und Prüfung der Zeitlimits fertig auf eigenem Branch, Messung offen |
| [J06](Aufgaben/J06.md) | Git-Tests beschleunigen, Zeitlimits zurücknehmen | In `main`, unter Windows in Actions bestätigt |
| [J07](Aufgaben/J07.md) | Push-Tests beschleunigen | Auf eigenem Branch, bereit zur Integration |
| [L05](Aufgaben/L05.md) | Nachrichtenfunktionen | L05a und L05b auf eigenem Branch, bereit zur Integration |
| [L01](Aufgaben/L01.md) | Erststart und Vorlagen | In `main` |
| [L03](Aufgaben/L03.md) | Arbeitsoberfläche | Umgesetzt und eingebunden auf eigenem Branch, nicht in `main` |
| [L11](Aufgaben/L11.md) | Bedienkomfort | Umgesetzt auf eigenem Branch, wartet auf L03 |
| [LOKALE-KI-FEHLER](Aufgaben/LOKALE-KI-FEHLER.md) | Fehler der lokalen Modellanbindung | Auf eigenem Branch, bereit zur Integration |

M04b, M05, J06 und J07 waren Nacharbeiten an bereits umgesetzten Aufgaben. Der verbindliche Status steht nur in der [Aufgabenliste](../../ki-agenten/FREEBUFF.md).

## Übergaben

- [An NEXUS 1 zu M06](Uebergaben/NEXUS-1-M06.md)
- [An Freebuff zu J07](Uebergaben/FREEBUFF-J07.md)
- [An den Integrationsverantwortlichen](Uebergaben/INTEGRATION.md)

## Pflege

Claude 3 ergänzt diesen Ordner nach jeder abgeschlossenen Teilphase und jedem wichtigen Zwischenstand, jeweils auf dem eigenen Aufgabenbranch. Für laufende Kennungen gilt zusätzlich die [Übergabedatei](../../uebergaben/README.md). Einzelheiten stehen nur dort, hier folgen Zusammenfassung und Link.

Commits sind doppelt verknüpft: `Git-Verlauf` öffnet die Notiz im Obsidian-Vault, der zweite Link den Commit auf GitHub.
