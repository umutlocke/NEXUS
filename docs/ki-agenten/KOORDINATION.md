# Koordination der parallelen Entwicklung

Sechs Agenten und zwei Entwickler arbeiten gleichzeitig. Diese Datei regelt Zuständigkeiten und Reihenfolge. Status und Abnahmekriterien stehen nur in [FREEBUFF.md](FREEBUFF.md), die Regeln in [AGENTS.md](../../AGENTS.md), der Ablauf mit Git in der [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Zuständigkeiten

| Agent | Branch | Kennung | Auftrag |
|---|---|---|---|
| Codex | neuer Branch von `main` | K12 | MCP und Werkzeuge, vorgesehen. K03 bis K09 sind integriert, [bisheriger Auftrag](AUFTRAG-CODEX.md) |
| Freebuff 1 | eigener Branch von `main` | L07a | Terminalverwaltung. Lokale Modelle sind abgeschlossen, J12 auf `freebuff/j12-projekttrennung` ruht |
| Freebuff 2 | eigener Branch auf Basis von `freebuff/j11c-backup` | J11d | Vollständige Sicherung der Skills. J11c ist bereit zur Prüfung, J13 bis J15 und J08 liegen auf eigenen Branches |
| Claude 1 | `claude/…` je Etappe | Integration | Gesamtintegration und GitHub-Prüfungen, [Bericht](../reviews/INTEGRATION-2026-12-30.md) |
| Claude 2 | `claude/beta-upgrade-abnahme` | Upgrade | Beta-Upgrade und Datenmigration. M08 ist [bereit zur Integration](AUFTRAG-CLAUDE-2.md) |
| Claude 3 | `claude/l05b-nachrichtenverwaltung` | L05b | Nachrichtenverwaltung ohne neues Schema. L05a ist bereit zur Integration, der Benchmark auf `claude/local-ai-benchmark` wartet auf Freigabe |

Den Integrationsverantwortlichen benennen die beiden Entwickler ausdrücklich, jeweils für eine Integration. Ohne diesen Auftrag führt kein Agent etwas nach `main` zusammen. Ein Agent beginnt erst, wenn ein Entwickler ihn startet.

## Abhängigkeiten

| Kennung | Voraussetzung | Erfüllt | Wirkt auf |
|---|---|---|---|
| J09 | M01, M02, J05 | ja | Parallele Agenten. Die Anbindung an Aufträge ist seit der Integration von M07 möglich |
| J10 | keine | ja | J11 |
| J15 | J13, M03 | nein, J13 fehlt | Anbindung der Vorschläge an den Editor |
| J12 | M03 | ja | Skills je Projekt aus K11, erneute Abnahme des Beta-Upgrades |
| K14, O01 bis O04 | M07 | ja | Neue Aufträge über die Warteschlange einreihen |

**J08 (Konflikte)** ist nicht integriert. Auf dem Branch fehlen `core/git.ts` und `tests/git.test.ts`, Freebuff 2 stellt sie bereit, siehe [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md). J09 setzt J08 nicht voraus, darf aber selbst keine Konflikte lösen.

## Berührungspunkte

| Stelle | Beteiligt | Regelung |
|---|---|---|
| `core/runner.ts`, `core/chat.ts`, `core/harness.ts`, `core/bus.ts` | M07 | M07 ist integriert. Änderungen vorher abstimmen |
| `core/chat.ts`, `core/bus.ts` | L05b, J12 | L05b darf nur strengere Prüfungen für Zitate ergänzen. J12 kommt danach und passt sich an |
| `core/providers.ts`, `shared/capabilities.ts`, `shared/models.ts` | K03 bis K05 | K03 bis K05 sind integriert. Die Signatur von `Providers.invoke` bleibt stabil, weil M07 darauf aufbaut |
| `core/usage.ts` | M07, K03 | M07 ändert Grenzen und Reservierung. K03 liefert nur Messwerte über den vorhandenen `report` |
| `core/git.ts`, `core/git-remote.ts`, `core/clone.ts` | J09 | J09 ist integriert. J08 ändert `core/git.ts`, J10 liest das Manifest über die Projektgrenzen, nicht über Git |
| `core/projects.ts` | J10, J09 | J10 ist integriert und ergänzt die Projektkennung. J09 registriert Worktrees nicht als normales Projekt, ohne es abzustimmen |
| `ui/workspace.tsx` | J11, J13, J14, J15 | Je ein eigener Bereich in eigener Datei, hier nur die Einbindung. Nacheinander integrieren |
| `ui/vault.tsx`, `vault` in `shared/api.ts` und `core/harness.ts` | M07, K03 | Notizen gehen nur an lokale Modelle und werden nicht gespeichert. Das gilt auch für Warteschlange, Wiederholung und neue Anbieter |
| `core/backup.ts` | Beta-Upgrade | Wiederholung bei gesperrter Datenbank und Prüfung fremder Profile sind mit Claude 1 abgestimmt, dazu der Block zum Öffnen des Profils in `core/main.ts`. Die Dateien von J11 (`exchange-state.json`, Skill-Dateien) kommen erst mit J11 in die Sicherung, siehe Übergabe des Beta-Upgrades |
| `core/history.ts` | M08, J12 | Änderungen nur auf diesen Branches |
| `ui/app.tsx` | M08, J12 | L01, L03, L11 und K05 sind integriert. Hier nur einbinden, Inhalte in eigene Dateien |
| `core/tasks.ts` | M08 | D4 (lange Kartenverläufe) ist zurückgestellt |
| `core/schema.ts` | alle | Nummer nach der [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien) |

## Reihenfolge der nächsten Integrationen

Stand 01.01.2027. Jede Zeile ist eine eigene Etappe. Konflikte sind probeweise gegen `main` ermittelt, für die Zeilen 1 bis 4 mit Pull Request 12, für die übrigen mit Pull Request 10.

| Nr. | Etappe | Bereit | Konflikte im Code | Grund für den Platz |
|---|---|---|---|---|
| 1 | M08e | ja | `tests/letters-ui.mjs`, `tests/memory-ui.mjs`, `core/graph.ts` | Behebt den Scrollfehler, den L05a braucht |
| 2 | L05a | ja | gering, `tests/letters-ui.mjs` | Enthält die Scrollkorrektur aus M08e schon, nicht doppelt übernehmen |
| 3 | Beta-Upgrade | ja | keine | J11c enthält einen früheren Stand, deshalb vorher einzeln |
| 4 | K11 mit K10, J11 bis J11c | nach Entscheidung zu OB03 | `ui/board.tsx` | `freebuff/j11c-backup` enthält alles als einen Commit, auch OB03. Die Einzelbranches nicht zusätzlich übernehmen |
| 5 | L05b | nein | noch offen | Baut auf L05a auf |
| 6 | J13 | nein | `core/main.ts`, `core/preload.ts`, `shared/api.ts`, `ui/workspace.tsx` | Ersetzt den Editor, daher vor J14 und J15 |
| 7 | J14 | nein | `core/main.ts`, `core/preload.ts`, `ui/workspace.tsx` | Fachlich unabhängig, trifft aber denselben Arbeitsbereich |
| 8 | J15 | nein | `ui/workspace.tsx` | Setzt J13 voraus |
| 9 | J12 | nein | zehn Dateien, darunter `core/schema.ts`, `core/runner.ts` und `ui/app.tsx` | Größter Eingriff, siehe unten |

J08 wartet auf zwei fehlende Dateien. OB03 und die Markenstrategie kommen nur auf ausdrücklichen Wunsch der Entwickler nach `main`.

### J12 bis J15

- **J13 → J15:** Feste Abhängigkeit laut Aufgabenliste. J15 läuft bisher in einem eigenen Reiter, die Anbindung an den neuen Editor fehlt.
- **J13 und J14:** Keine fachliche Abhängigkeit, aber dieselben Dateien. Deshalb nacheinander.
- **J12:** Technisch unabhängig von J13 bis J15. Der Branch beruht auf einem alten Stand und verwendet Schema 5. In `main` gilt Schema 8, J12 braucht voraussichtlich Nummer 9. Der Branch muss zuerst `main` übernehmen, danach ist die Abnahme des Beta-Upgrades mit dem neuen Schema zu wiederholen.
- **K11 und J12:** Skills je Projekt wirken im Aufgabenformular erst, wenn dort ein Projekt bekannt ist. Das bringt J12.
- **Für J12 bis J15 fehlen** die Prüfung in der laufenden App und die Übernahme des aktuellen `main` in den Branch.

Nach jeder Integration übernehmen die übrigen Agenten `main` in ihren Branch.

## Projektgedächtnis

Jeder Agent protokolliert seine Arbeit in der Übergabedatei seiner Kennung. Daraus entsteht das gemeinsame [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Ein Zugriff auf den lokalen Vault ist dafür nicht nötig. Die offenen Punkte OB02 bis OB09 sind noch keinem Agenten zugewiesen.

## Blockaden

Hängt eine Aufgabe an einer Entscheidung, den Vorschlag in die [Übergabedatei](../uebergaben/README.md) schreiben, pushen und an einem unabhängigen Teil weiterarbeiten. Nicht in fremde Bereiche ausweichen.
