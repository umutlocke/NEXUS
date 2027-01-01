# Koordination der parallelen Entwicklung

Sechs Agenten und zwei Entwickler arbeiten gleichzeitig. Diese Datei regelt Zuständigkeiten und Reihenfolge. Status und Abnahmekriterien stehen nur in [FREEBUFF.md](FREEBUFF.md), die Regeln in [AGENTS.md](../../AGENTS.md), der Ablauf mit Git in der [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Zuständigkeiten

| Agent | Branch | Kennung | Auftrag |
|---|---|---|---|
| Codex | neuer Branch von `main` | K12 | MCP und Werkzeuge, vorgesehen. K03 bis K09 sind integriert, [bisheriger Auftrag](AUFTRAG-CODEX.md) |
| Freebuff 1 | eigener Branch von `main` | L07a | Terminalverwaltung. Lokale Modelle sind abgeschlossen, J12 auf `freebuff/j12-projekttrennung` ruht |
| Freebuff 2 | eigener Branch auf Basis von `freebuff/j11c-backup` | J11d | Vollständige Sicherung der Skills. J11c ist bereit zur Prüfung, J13 bis J15 und J08 liegen auf eigenen Branches |
| Claude 1 | `claude/…` je Etappe | Integration | Gesamtintegration und GitHub-Prüfungen, [Bericht](../reviews/INTEGRATION-2026-12-30.md) |
| Claude 2 | `claude/beta-upgrade-abnahme` | Upgrade | Matrix mit Schema 9 und dem aktuellen `main` wiederholen. U2, U3, K09c und M08 sind integriert |
| Claude 3 | `claude/l05b-nachrichtenverwaltung` | L05b | Nachrichtenverwaltung ohne neues Schema. L05a ist integriert, der Benchmark auf `claude/local-ai-benchmark` wartet auf Freigabe |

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
| `core/backup.ts` | J11c, J11d | Das Beta-Upgrade ist integriert. J11c ergänzt `exchange-state.json`, J11d die Skill-Dateien. Beide übernehmen vorher `main` |
| `core/history.ts` | J12 | M08 ist integriert. Änderungen nur auf diesem Branch |
| `ui/app.tsx` | L05, J12 | L01, L03, L11, K05 und M08 sind integriert. Hier nur einbinden, Inhalte in eigene Dateien |
| `core/tasks.ts` | M08 | D4 (lange Kartenverläufe) ist zurückgestellt |
| `core/schema.ts` | alle | Nummer nach der [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien) |

## Reihenfolge der nächsten Integrationen

Stand 01.01.2027. Jede Zeile ist eine eigene Etappe. Konflikte sind probeweise gegen `main` ermittelt, für L05b und J11c mit dem Beta-Upgrade, für J12 bis J15 mit Pull Request 10.

| Nr. | Etappe | Bereit | Konflikte im Code | Grund für den Platz |
|---|---|---|---|---|
| 1 | Upgrade-Matrix wiederholen | nach dem Beta-Upgrade | keine | Claude 2 prüft alle Ausgangsstände mit Schema 9, M08 und L05a |
| 2 | L05b | ja, 083512c | keine | Die Rechte bei Zitaten sind abgestimmt |
| 3 | J11b, K10, K11, OB03 und J11c | ja, 267698a | `ui/board.tsx` | `freebuff/j11c-backup` enthält alles als zusammengehörigen Stand. Die Einzelbranches nicht zusätzlich übernehmen |
| 4 | J11d | in Prüfung | noch offen | Skill-Sicherung, eigene Etappe mit eigener Schemanummer |
| 5 | L07a | in Prüfung | noch offen | Terminalverwaltung |
| 6 | J13 | nein | `core/main.ts`, `core/preload.ts`, `shared/api.ts`, `ui/workspace.tsx` | Ersetzt den Editor, daher vor J14 und J15 |
| 7 | J14 | nein | `core/main.ts`, `core/preload.ts`, `ui/workspace.tsx` | Fachlich unabhängig, trifft aber denselben Arbeitsbereich |
| 8 | J15 | nein | `ui/workspace.tsx` | Setzt J13 voraus |
| 9 | J12 | nein | zehn Dateien, darunter `core/schema.ts`, `core/runner.ts` und `ui/app.tsx` | Größter Eingriff, siehe unten |

J08 wartet auf zwei fehlende Dateien. OB03 ist seit dem 01.01.2027 zur Integration freigegeben. Die Markenstrategie kommt nur auf ausdrücklichen Wunsch der Entwickler nach `main`.

### J12 bis J15

- **J13 → J15:** Feste Abhängigkeit laut Aufgabenliste. J15 läuft bisher in einem eigenen Reiter, die Anbindung an den neuen Editor fehlt.
- **J13 und J14:** Keine fachliche Abhängigkeit, aber dieselben Dateien. Deshalb nacheinander.
- **J12:** Technisch unabhängig von J13 bis J15. Der Branch beruht auf einem alten Stand und verwendet Schema 5. In `main` gilt Schema 9. J11d braucht voraussichtlich Nummer 10 und J12 die Nummer danach. Der Branch muss zuerst `main` übernehmen, danach ist die Abnahme des Beta-Upgrades mit dem neuen Schema zu wiederholen.
- **K11 und J12:** Skills je Projekt wirken im Aufgabenformular erst, wenn dort ein Projekt bekannt ist. Das bringt J12.
- **Für J12 bis J15 fehlen** die Prüfung in der laufenden App und die Übernahme des aktuellen `main` in den Branch.

Nach jeder Integration übernehmen die übrigen Agenten `main` in ihren Branch.

## Projektgedächtnis

Jeder Agent protokolliert seine Arbeit in der Übergabedatei seiner Kennung. Daraus entsteht das gemeinsame [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Ein Zugriff auf den lokalen Vault ist dafür nicht nötig. Die offenen Punkte OB02 bis OB09 sind noch keinem Agenten zugewiesen.

## Blockaden

Hängt eine Aufgabe an einer Entscheidung, den Vorschlag in die [Übergabedatei](../uebergaben/README.md) schreiben, pushen und an einem unabhängigen Teil weiterarbeiten. Nicht in fremde Bereiche ausweichen.
