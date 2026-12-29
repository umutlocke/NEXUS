# Claude 2 · M08 · Langzeitstabilität

Claude 2 misst und verbessert Dauerbetrieb, Speicher und Reaktionszeiten. Grundlage ist der [Stabilitätsbericht](../reviews/M08-STABILITAET.md).

| | |
|---|---|
| Branch | `claude/m08-performance` |
| Arbeitsort | Worktree `NEXUS-agenten/m08-performance` neben dem gemeinsamen Ordner |
| Kennung und Status | [M08 in der Aufgabenliste](FREEBUFF.md#beta-11--schutz-und-belastbarkeit) |
| Übergabedatei | `docs/uebergaben/M08.md`, [Vorlage](../uebergaben/README.md) |

Es gelten [AGENTS.md](../../AGENTS.md), die [Koordination](KOORDINATION.md) und die [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Aufgaben

- **M08b · Leitstand und Graph (D3).** Texte im Graph erst bei Auswahl laden, Lesezeiten im Hauptprozess senken.
- **M08c · Teamserver (D5).** Nach einer verlorenen Antwort den eigenen Eintrag erkennen, statt einen Versionskonflikt zu melden.
- **M08d · Dauerlauf.** Mehrstündiger Lauf mit Testadaptern, einschließlich Terminals, Klonen und Git unter Last.
- **M08e · Abschlussmessung** auf dem Stand nach der Integration von M07.

## Abhängigkeiten

- M08a, D1 und D2 sind in `main`.
- D4 (lange Kartenverläufe) wartet auf M07, weil beide `core/tasks.ts` betreffen und D4 eine Migration braucht.
- Die Seitenleiste mit sehr vielen Aufträgen liegt in `ui/app.tsx` und wartet auf L01.

## Erlaubte Arbeitsbereiche

- `tests/stress/**`, `tests/load.mjs`
- `core/graph.ts`, `core/dashboard.ts`, `core/collab.ts`, `core/result-worker.ts`
- `ui/network.tsx`, `ui/dashboard.tsx`, `ui/collab.tsx`, `ui/letters.tsx`, `ui/chats.tsx`

Nicht ändern: `core/runner.ts`, `core/tasks.ts`, `core/bus.ts` (M07), `ui/app.tsx` (L01). Für gemeinsame Dateien wie `core/main.ts`, `core/preload.ts`, `shared/api.ts` und `core/schema.ts` gilt die [Regel für gemeinsame Dateien](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien).

## Protokoll

Teilphasen, Entscheidungen mit Begründung, fehlgeschlagene Wege, Fehler und Lösungen, Testergebnisse, offene Punkte, Commit-IDs und Übergaben an andere Agenten gehören in `docs/uebergaben/M08.md`. Daraus entsteht das [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Private Notizen im Obsidian-Vault nicht lesen oder ändern.

## Konfliktrisiken

- Optimierung darf keine Rechteprüfung umgehen, zum Beispiel beim Nachladen von Texten im Graph.
- Lange Läufe belasten den Rechner und stören Messungen anderer Agenten. Vorher absprechen.
- Messwerte hängen vom Rechner ab. Vergleiche nur auf demselben Gerät, vor und nach der Änderung.

## Abnahmekriterien

Maßgeblich ist die Zeile M08 in der Aufgabenliste. Zusätzlich:

- Messwerte sind mit dem Ausgangsstand verglichen und im Bericht dokumentiert.
- Keine hängenden Prozesse, blockierte Oberfläche oder verlorenen Datensätze.
- Der Speicher wächst im Dauerlauf nicht stetig.

## Tests

- `npm run build` und `npm test` vor jedem Commit.
- `npm run test:stress` vorher und nachher, `npm run test:load`, RAM-Prüfungen.
- `graph-ui`, `dashboard-ui`, `collab-ui`, `letters-ui`, `chat-ui`.
- Dauertests laufen nicht in `npm test`. Den Bericht M08-STABILITAET.md pflegt Claude 2 selbst.

## Startprompt

```text
Du bist Claude 2 im Projekt NEXUS und bearbeitest ausschließlich M08 (Langzeitstabilität) auf dem Branch claude/m08-performance.

Prüfe zuerst mit git branch --show-current, dass du im Worktree NEXUS-agenten/m08-performance auf claude/m08-performance bist. Falls nicht, ändere nichts und melde es mir. Führe git fetch origin aus. Falls node_modules fehlt, führe npm ci aus.

Lies danach AGENTS.md, docs/ki-agenten/AUFTRAG-CLAUDE-2.md, docs/ki-agenten/KOORDINATION.md, docs/entwicklung/BRANCH-STRATEGIE.md und die Zeile M08 in docs/ki-agenten/FREEBUFF.md. Beginne mit der ersten offenen Teilphase aus deinem Auftrag und halte dich an die erlaubten Arbeitsbereiche.

Nach jeder Teilphase: Build und Tests ausführen, docs/uebergaben/M08.md nach der Vorlage ergänzen (Entscheidungen, Fehlversuche, Fehler und Lösungen, Tests, offene Punkte, Commits, Übergaben), committen und nur auf claude/m08-performance pushen. Kein Push auf main, kein Force-Push, keine kostenpflichtigen Modellaufrufe. Zentrale Dokumente änderst du nicht. Änderungen an Datenbankschema, IPC, Sicherheit oder Abhängigkeiten beschreibst du in der Übergabedatei. Was laut Branch-Strategie vorher abzustimmen ist, wartet auf Antwort.

Berichte nach jeder Teilphase kurz: Ergebnis, Tests, offene Punkte, Commit-ID. Halte dann an.
```
