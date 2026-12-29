# Freebuff 1 · J09 · Git-Worktrees

Freebuff 1 ermöglicht getrennte Branches und Arbeitskopien je Auftrag, damit zwei Agenten dieselbe Datei isoliert bearbeiten können.

| | |
|---|---|
| Branch | `freebuff/j09-worktrees` |
| Arbeitsort | Eigener Klon oder eigene Freebuff-Umgebung, Branch `freebuff/j09-worktrees` vor der ersten Änderung auswählen |
| Kennung und Status | [J09 in der Aufgabenliste](FREEBUFF.md#beta-8--git-und-zusammenarbeit) |
| Übergabedatei | `docs/uebergaben/J09.md`, [Vorlage](../uebergaben/README.md) |

Es gelten [AGENTS.md](../../AGENTS.md), die [Koordination](KOORDINATION.md) und die [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Aufgaben

- **J09a · Entwurf zur Sicherheit.** Zuerst klären, wie ein Worktree geprüft wird, und den Vorschlag abstimmen (siehe Risiken). Erst danach Code dazu schreiben.
- **J09b · Anlegen und Anzeigen.** Worktree mit eigenem Branch nach Bestätigung anlegen, vorhandene anzeigen. Besitz, offene Dateien und Abbruchzustand speichern.
- **J09c · Vergleich und Übernahme.** Unterschiede zwischen zwei Worktrees zeigen. Übernahme nur nach Sichtprüfung und nur ohne Konflikt.
- **J09d · Entfernen.** Nur eigene, saubere Worktrees und nur nach Bestätigung.

## Abhängigkeiten

- M01, M02, J05 und J07 sind in `main`.
- Die Zuordnung zu laufenden Aufträgen in `core/runner.ts` gehört nicht zu diesem Auftrag. Sie folgt nach der Integration von M07.
- J08 (Konflikte) fehlt. Bei einem Konflikt abbrechen und den Stand erhalten.

## Erlaubte Arbeitsbereiche

- Neu: `core/worktrees.ts`, `shared/worktrees.ts`, `ui/worktrees.tsx`, `tests/worktrees.test.ts`, `tests/worktrees-ui.mjs`
- `core/git.ts`, `core/git-remote.ts`, `core/clone.ts`, `ui/git-tab.tsx`

Nicht ändern: `core/runner.ts`, `core/chat.ts` (M07), `ui/app.tsx` (L01), Manifestdateien (J10). Für gemeinsame Dateien wie `core/main.ts`, `core/preload.ts`, `shared/api.ts` und `core/schema.ts` gilt die [Regel für gemeinsame Dateien](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien).

## Protokoll

Teilphasen, Entscheidungen mit Begründung, fehlgeschlagene Wege, Fehler und Lösungen, Testergebnisse, offene Punkte, Commit-IDs und Übergaben an andere Agenten gehören in `docs/uebergaben/J09.md`. Daraus entsteht das [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Private Notizen im Obsidian-Vault nicht lesen oder ändern.

## Konfliktrisiken

- **Bewusste Sperre aus M06.** `repository` und `requireOwnData` in `core/git.ts` lehnen Git-Daten außerhalb des Projektordners ab. `git worktree` arbeitet genau so: `.git` ist eine Datei, `commondir` zeigt auf das Hauptrepository. Die Sperre nicht allgemein lockern. Denkbar ist eine Ausnahme nur für Worktrees, die NEXUS selbst angelegt hat und deren Pfade und Identität gespeichert sind.
- Die Konfiguration des Hauptrepositorys gilt auch im Worktree. `inspect` muss vor jeder Aktion laufen.
- Verknüpfte Ordner und Pfade außerhalb der Freigabe bleiben gesperrt.
- `ui/workspace.tsx` wird auch von J10 berührt.

## Abnahmekriterien

Maßgeblich ist die Zeile J09 in der Aufgabenliste. Zusätzlich:

- Zwei Worktrees ändern dieselbe Datei, ohne sich zu beeinflussen.
- Ein Absturz hinterlässt keinen unklaren Besitz. Nach dem Neustart ist der Zustand sichtbar.
- Fremde oder geänderte Arbeit wird nie automatisch gelöscht.
- Alle Tests in `tests/hostile-git.test.ts` bestehen unverändert.

## Tests

- `npm run build` und `npm test` vor jedem Commit.
- Temporäre Repositories, mindestens: zwei Worktrees, belegter Branch, fremder Worktree, manipulierte `.git`-Datei, Abbruch beim Anlegen, geänderter Stand beim Entfernen.
- `project-ui`, `hostile-ui` und der neue Oberflächentest.
- Jeder Git-Test bleibt unter den vorgegebenen 5 Sekunden. Kein pauschal höheres Zeitlimit.

## Startprompt

```text
Du bist Freebuff 1 im Projekt NEXUS und bearbeitest ausschließlich J09 (Git-Worktrees) auf dem Branch freebuff/j09-worktrees.

Führe zuerst aus: git fetch origin, dann git switch freebuff/j09-worktrees, dann git branch --show-current. Zeigt der letzte Befehl nicht freebuff/j09-worktrees, ändere nichts und melde es mir. Falls node_modules fehlt, führe npm ci aus.

Lies danach AGENTS.md, docs/ki-agenten/AUFTRAG-FREEBUFF-1.md, docs/ki-agenten/KOORDINATION.md, docs/entwicklung/BRANCH-STRATEGIE.md und die Zeile J09 in docs/ki-agenten/FREEBUFF.md. Beginne mit der ersten offenen Teilphase aus deinem Auftrag und halte dich an die erlaubten Arbeitsbereiche.

Nach jeder Teilphase: Build und Tests ausführen, docs/uebergaben/J09.md nach der Vorlage ergänzen (Entscheidungen, Fehlversuche, Fehler und Lösungen, Tests, offene Punkte, Commits, Übergaben), committen und nur auf freebuff/j09-worktrees pushen. Kein Push auf main, kein Force-Push, keine kostenpflichtigen Modellaufrufe. Zentrale Dokumente änderst du nicht. Änderungen an Datenbankschema, IPC, Sicherheit oder Abhängigkeiten beschreibst du in der Übergabedatei. Was laut Branch-Strategie vorher abzustimmen ist, wartet auf Antwort.

Berichte nach jeder Teilphase kurz: Ergebnis, Tests, offene Punkte, Commit-ID. Halte dann an.
```
