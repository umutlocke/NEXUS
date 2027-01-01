# OB03a · Bestandsaufnahme der Entwicklungsprotokolle

Stand 30.12.2026, `main` bei 1b2f06a, 24 Branches auf GitHub. Gelesen wurden nur Dateien auf GitHub, keine Chats und keine Notizen aus dem Vault. Die Liste ist eine Momentaufnahme. Den jeweils aktuellen Stand erzeugt das Werkzeug aus OB03b im Vault.

## Vorhandene Protokolle

| Kennung | Übergabedatei liegt auf | Agent | Vorschlag | Bereit |
|---|---|---|---|---|
| J07 (Testlaufzeit) | `claude/j07-testlaufzeit`, `claude/integration-etappen` | Claude NEXUS 3 | fertig | ja |
| J08 | `freebuff/j08-konflikte` | Freebuff NEXUS 2 | fertig | ja, genannter Stand fehlt auf GitHub |
| J09 | `freebuff/j09-worktrees`, `claude/integration-etappen` | Freebuff NEXUS 1 | „umgesetzt und geprüft“ | nein, inzwischen integriert |
| J10 | `freebuff/j10-projektmanifest` | Freebuff NEXUS 2 | fertig | ja |
| J12 | `freebuff/j12-projekttrennung` | Freebuff NEXUS 1 | teilweise | nein |
| K03 | `codex/k03-api`, `claude/integration-etappen` | Codex | fertig | ja |
| L01 | `claude/l01-oberflaeche`, `claude/integration-etappen` | Claude NEXUS 3 | fertig | ja |
| L03 | `claude/l03-arbeitsoberflaeche` | Claude NEXUS 3 | teilweise | nein |
| M07 | `claude/m07-ressourcen`, `claude/integration-etappen` | Claude NEXUS 1 | teilweise | ja |
| M08 | `claude/m08-performance` | Claude NEXUS 2 | teilweise | ja |
| STRATEGIE | `codex/strategie-roadmap` | Codex | keiner | unbekannt |

| Agent | Persönlicher Verlauf | Liegt auf |
|---|---|---|
| Claude NEXUS 1 | `Claude-1`, 20 Dateien | `claude/integration-etappen` |
| Claude NEXUS 2 | `Claude-2`, 13 Dateien | `claude/m08-performance` |
| Claude NEXUS 3 | `Claude-3`, 14 Dateien | `claude/integration-etappen` |
| Freebuff NEXUS 1 | `Freebuff-1`, 26 Dateien | `claude/integration-etappen` |
| Freebuff NEXUS 2 | `Freebuff-2`, 19 und 14 Dateien in zwei Fassungen | `freebuff/j08-konflikte`, `freebuff/j10-projektmanifest` |
| Codex | keiner | nirgends |

Auf `main` liegt bisher keines dieser Protokolle, nur die [Vorlage](../uebergaben/README.md).

## Fehlende Angaben

- Codex hat keinen Agentenverlauf. Seine Arbeit ist nur über K03, STRATEGIE und Commits belegt.
- STRATEGIE folgt nicht der Vorlage: kein Status, keine Bereitschaft, keiner der zehn Abschnitte.
- J07 enthält im Verlauf keine Commit-ID.
- J09 nennt „umgesetzt und geprüft“. Das entspricht keinem der drei Werte aus der Vorlage.
- J08 nennt drei IDs und J10 eine ID, die kein Commit auf GitHub sind. Bei J08 ist der als bereit gemeldete Stand darunter.
- Sechs Aufgabennotizen von Claude NEXUS 3 nennen keinen Status.
- Die Vorlage hat kein Feld für den Agenten. Er steht bei J07 und K03 nur im Fließtext und bei anderen nur in der Koordination.
- Mehrere als bereit gemeldete Übergaben nennen keinen Commit, für den das gilt: J07, J10, K03, M08.

## Widersprüche

- **J08.** Die Übergabe meldet einen Stand als bereit, den GitHub nicht kennt. Laut Agentenverlauf fehlen zwei Quelldateien auf dem Branch. Der Code dort hat noch Datenbankschema 2, `main` hat 4.
- **J07.** Die Aufgabenliste führt J07 als fertig, die Übergabe J07 betrifft eine spätere Nacharbeit an den Testlaufzeiten.
- **Koordination.** `main` und `claude/integration-etappen` enthalten verschiedene Fassungen. Die neuere nennt andere Aufträge, zum Beispiel J12 für Freebuff NEXUS 1. Verbindlich ist bis zur Integration die Fassung auf `main`.
- **Datenbankschema.** Nummer 5 wurde unabhängig für M07, L01, J09, J10 und J12 vergeben. M07, L01 und J09 sind auf dem Integrationsbranch bereits auf 5 bis 7 verteilt. J10 und J12 brauchen neue Nummern.
- **Zusammenführung.** Gegen `claude/integration-etappen` geprüft haben J08 (6 Dateien), J10 (4), J12 (10) und M08 (`core/preload.ts`) Konflikte.

## Doppelte Einträge

- Der Verlauf von Freebuff NEXUS 2 wurde auf zwei Branches unabhängig geändert: CHRONIK, INDEX, NEXUS-2, OFFENE-PUNKTE und Anhang/README. Bei der Integration gehen ohne Zusammenführung Einträge verloren.
- J06, J07, L01, M04, M05 und M08 stehen in den Verläufen mehrerer Agenten. Das ist erklärbar, weil Umsetzung und Integration getrennt beschrieben sind.
- Entscheidungen und Fehler stehen oft in der Übergabe und im persönlichen Verlauf, aber anders formuliert. Regeln erkennen nur gleichen Wortlaut. Solche Paare bleiben als zwei Einträge stehen.

## Folgen für OB03b

- Nummern wie E1 oder F3 vergibt jeder Agent für sich. Eindeutig wird ein Eintrag erst mit Datei und Agent.
- Tabellen, Überschriften und Listen kommen für denselben Zweck vor. Das Werkzeug muss alle drei lesen.
- Der Status aus der Aufgabenliste auf `main` ist verbindlich. Alles andere erscheint daneben als Vorschlag oder Vorschau.
