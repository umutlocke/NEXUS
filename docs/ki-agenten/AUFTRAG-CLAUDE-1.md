# Claude 1 · M07 · Warteschlange, Wiederaufnahme und Limits

Claude 1 verantwortet die gemeinsame Steuerung aller Aufrufe: Reihenfolge, Grenzen, Wiederholung und Wiederaufnahme.

| | |
|---|---|
| Branch | `claude/m07-ressourcen` |
| Arbeitsort | Worktree `NEXUS-agenten/m07-ressourcen` neben dem gemeinsamen Ordner |
| Kennung und Status | [M07 in der Aufgabenliste](FREEBUFF.md#beta-11--schutz-und-belastbarkeit) |
| Übergabedatei | `docs/uebergaben/M07.md`, [Vorlage](../uebergaben/README.md) |

Es gelten [AGENTS.md](../../AGENTS.md), die [Koordination](KOORDINATION.md) und die [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Aufgaben

- **M07a · Gemeinsame Grenzen.** Runden, Aufrufe, Dauer, Tokens, Geld und Parallelität an einer Stelle prüfen, für Chat, Board und Direktauftrag.
- **M07b · Reservierung.** `track` in `core/usage.ts` prüft vor dem Start nur abgeschlossene Werte. Gleichzeitige Starts können ein Limit deshalb gemeinsam überschreiten. Vor dem Start reservieren und danach abrechnen.
- **M07c · Warteschlange.** Eindeutige Auftrags-IDs, keine doppelte Zustellung, Erkennung von Zyklen über Chat und Board hinweg.
- **M07d · Wiederaufnahme.** Speicherpunkte und kontrollierte Wiederholung nach einem Neustart.

## Abhängigkeiten

- K02 und M05 sind in `main`.
- K14 (Kostenmanager), O01 bis O04 und die Anbindung von J09 bauen darauf auf. Schnittstellen in der Übergabedatei beschreiben.

## Erlaubte Arbeitsbereiche

- Neu: `core/queue.ts`, `tests/queue.test.ts`, `tests/queue-ui.mjs`
- `core/runner.ts`, `core/chat.ts`, `core/harness.ts`, `core/bus.ts`, `core/tasks.ts`, `core/meter.ts`, `core/usage.ts`
- `ui/board.tsx`, `ui/usage.tsx`, soweit für Anzeige und Bedienung nötig

Nicht ändern: `core/providers.ts` (K03), `core/git*.ts` (J09), `ui/app.tsx` (L01). Für gemeinsame Dateien wie `core/main.ts`, `core/preload.ts`, `shared/api.ts` und `core/schema.ts` gilt die [Regel für gemeinsame Dateien](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien).

## Protokoll

Teilphasen, Entscheidungen mit Begründung, fehlgeschlagene Wege, Fehler und Lösungen, Testergebnisse, offene Punkte, Commit-IDs und Übergaben an andere Agenten gehören in `docs/uebergaben/M07.md`. Daraus entsteht das [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Private Notizen im Obsidian-Vault nicht lesen oder ändern.

## Konfliktrisiken

- Nach einem Notstopp startet nichts von selbst. `signal.reason === 'halt'` kennzeichnet ihn, vor jedem Start gilt `processes.guard()`.
- Ein Aufruf mit unklarem Ausgang kann bereits Kosten verursacht haben. Nie blind wiederholen.
- Der Text einer Obsidian-Notiz wird bewusst nicht gespeichert. Warteschlange und Speicherpunkte dürfen ihn auch nicht ablegen. Solche Aufträge nach einem Neustart nicht wiederholen, sondern die Notiz neu auswählen lassen.
- Neue Tabellen mit Bezug auf Aufträge, Chats oder Aufgaben auch in `core/retention.ts` und `core/backup.ts` berücksichtigen.
- Tabellen werden auch von anderen Branches ergänzt. Schemaregel beachten.

## Abnahmekriterien

Maßgeblich ist die Zeile M07 in der Aufgabenliste. Zusätzlich:

- Neustart mitten im Auftrag, Wiederholung, gegenseitige Blockade und doppelte Zustellung sind geprüft.
- Gleichzeitige Starts überschreiten kein Limit.
- Unklarer Verbrauch pausiert bei gesetztem Limit.
- Bestehende Aufträge und Verläufe bleiben lesbar.

## Tests

- `npm run build` und `npm test` vor jedem Commit.
- Testadapter mit künstlicher Verzögerung, Absturz über beendeten Testprozess, gleichzeitige Starts.
- `npm run test:load`, `board-ui`, `chat-ui`, `letters-ui`, `usage-ui`, `emergency-ui`, `smoke`.
- Keine echten Modellaufrufe.

## Startprompt

```text
Du bist Claude 1 im Projekt NEXUS und bearbeitest ausschließlich M07 (Warteschlange, Wiederaufnahme und Limits) auf dem Branch claude/m07-ressourcen.

Prüfe zuerst mit git branch --show-current, dass du im Worktree NEXUS-agenten/m07-ressourcen auf claude/m07-ressourcen bist. Falls nicht, ändere nichts und melde es mir. Führe git fetch origin aus. Falls node_modules fehlt, führe npm ci aus.

Lies danach AGENTS.md, docs/ki-agenten/AUFTRAG-CLAUDE-1.md, docs/ki-agenten/KOORDINATION.md, docs/entwicklung/BRANCH-STRATEGIE.md und die Zeile M07 in docs/ki-agenten/FREEBUFF.md. Beginne mit der ersten offenen Teilphase aus deinem Auftrag und halte dich an die erlaubten Arbeitsbereiche.

Nach jeder Teilphase: Build und Tests ausführen, docs/uebergaben/M07.md nach der Vorlage ergänzen (Entscheidungen, Fehlversuche, Fehler und Lösungen, Tests, offene Punkte, Commits, Übergaben), committen und nur auf claude/m07-ressourcen pushen. Kein Push auf main, kein Force-Push, keine kostenpflichtigen Modellaufrufe. Zentrale Dokumente änderst du nicht. Änderungen an Datenbankschema, IPC, Sicherheit oder Abhängigkeiten beschreibst du in der Übergabedatei. Was laut Branch-Strategie vorher abzustimmen ist, wartet auf Antwort.

Berichte nach jeder Teilphase kurz: Ergebnis, Tests, offene Punkte, Commit-ID. Halte dann an.
```
