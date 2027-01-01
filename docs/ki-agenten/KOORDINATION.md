# Koordination der parallelen Entwicklung

Sieben Agenten und zwei Entwickler arbeiten gleichzeitig. Diese Datei regelt Zuständigkeiten und Reihenfolge. Status und Abnahmekriterien stehen nur in [FREEBUFF.md](FREEBUFF.md), die Regeln in [AGENTS.md](../../AGENTS.md), der Ablauf mit Git in der [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Zuständigkeiten

| Agent | Branch | Kennung | Auftrag |
|---|---|---|---|
| Claude 1 | `claude/…` je Etappe | Integration | Gesamtintegration, GitHub-Prüfungen und Bericht zur Beta 8, [Stand](../reviews/INTEGRATION-2026-12-30.md) |
| Claude 1.1 | `claude/n03-n05-release-integration` | N03a, N04a, N05a bis N05c | Startseite, Windows-Update, Signierung und Release-Ablauf auf Basis von `codex/n05-startseite` |
| Claude 2 | `claude/m05b-prozesssicherheit` | M05 | Prozessbäume, Notstopp und verwaiste Prozesse. Davor die Upgrade-Matrix |
| Claude 3 | `claude/local-ai-benchmark`, `claude/lokale-ki-fehler` | lokale KI | Benchmark mit LM Studio und Ollama, nur mit Freigabe. Dazu Wiederholung nach Zeitüberschreitung (Z2) und irreführende Meldungen (Z3) |
| Freebuff 1 | `freebuff/l07a-terminal` | L07 | Fensterlose Hintergrundaufgaben. L07a ist integriert, Vollbild ist offen |
| Freebuff 2 | `freebuff/j08-konflikte` | J08 | Konfliktverwaltung. J11d ist integriert |
| Codex | `codex/k12-werkzeuge` | K12 | K12a liegt vor, es folgen K12b bis K12d |

Den Integrationsverantwortlichen benennen die beiden Entwickler ausdrücklich, jeweils für eine Integration. Ohne diesen Auftrag führt kein Agent etwas nach `main` zusammen. Ein Agent beginnt erst, wenn ein Entwickler ihn startet.

## Abhängigkeiten

| Kennung | Voraussetzung | Erfüllt | Wirkt auf |
|---|---|---|---|
| J09 | M01, M02, J05 | ja | Parallele Agenten. Die Anbindung an Aufträge ist seit der Integration von M07 möglich |
| J10 | keine | ja | J11 |
| J15 | J13, M03 | nein, J13 fehlt | Anbindung der Vorschläge an den Editor |
| J12 | M03 | ja | Skills je Projekt aus K11, erneute Abnahme des Beta-Upgrades |
| K14, O01 bis O04 | M07 | ja | Neue Aufträge über die Warteschlange einreihen |

**J08 (Konflikte)** ist nicht integriert. Die fehlenden Dateien `core/git.ts` und `tests/git.test.ts` sind nachgereicht und noch nicht geprüft. J09 setzt J08 nicht voraus, darf aber selbst keine Konflikte lösen.

## Berührungspunkte

| Stelle | Beteiligt | Regelung |
|---|---|---|
| `core/runner.ts`, `core/chat.ts`, `core/harness.ts`, `core/bus.ts` | M07 | M07 ist integriert. Änderungen vorher abstimmen |
| `core/chat.ts`, `core/bus.ts` | J12 | L05b ist integriert. `pinned`, `readers` und `find-letters` brauchen dieselbe Projektprüfung wie `window` |
| `core/providers.ts`, `shared/capabilities.ts`, `shared/models.ts` | K03 bis K05 | K03 bis K05 sind integriert. Die Signatur von `Providers.invoke` bleibt stabil, weil M07 darauf aufbaut |
| `core/usage.ts` | M07, K03 | M07 ändert Grenzen und Reservierung. K03 liefert nur Messwerte über den vorhandenen `report` |
| `core/git.ts`, `core/git-remote.ts`, `core/clone.ts` | J09 | J09 ist integriert. J08 ändert `core/git.ts`, J10 liest das Manifest über die Projektgrenzen, nicht über Git |
| `core/projects.ts` | J10, J09 | J10 ist integriert und ergänzt die Projektkennung. J09 registriert Worktrees nicht als normales Projekt, ohne es abzustimmen |
| `ui/workspace.tsx` | J11, J13, J14, J15 | Je ein eigener Bereich in eigener Datei, hier nur die Einbindung. Nacheinander integrieren |
| `ui/vault.tsx`, `vault` in `shared/api.ts` und `core/harness.ts` | M07, K03 | Notizen gehen nur an lokale Modelle und werden nicht gespeichert. Das gilt auch für Warteschlange, Wiederholung und neue Anbieter |
| `core/backup.ts` | N05c | J11c und J11d sind integriert. Fehler behalten ihre Ursache (`cause`), sonst bricht das Upgrade bei einer kurzen Sperre ab. Das Windows-Update aus N05c ruft `saveProfile` und `verifyProfile` auf und sichert damit denselben Umfang |
| `core/history.ts` | J12 | M08 ist integriert. Änderungen nur auf diesem Branch |
| `ui/app.tsx` | L05, J12 | L01, L03, L11, K05 und M08 sind integriert. Hier nur einbinden, Inhalte in eigene Dateien |
| `core/tasks.ts` | M08 | D4 (lange Kartenverläufe) ist zurückgestellt |
| `core/schema.ts` | alle | Nummer nach der [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien) |

## Reihenfolge der nächsten Integrationen

Stand 01.01.2027. Jede Zeile ist eine eigene Etappe. Konflikte sind probeweise gegen den Stand mit L07a ermittelt.

| Nr. | Etappe | Branch | Konflikte im Code | Hinweis |
|---|---|---|---|---|
| 1 | Lokale KI | `claude/lokale-ki-fehler`, `claude/local-ai-benchmark` | keine | Z2 und Z3 sind fertig (747dd61), dazu Prüfwerkzeuge ohne Programmcode |
| 2 | M05 | `claude/m05b-prozesssicherheit` | keine | Fertig (9bb223a), [auf drei Plattformen geprüft](https://github.com/umutlocke/NEXUS/actions/runs/53199363289). Mit der lokalen KI auf `claude/prozesse-lokale-ki` zusammengeführt |
| 3 | N03a, N04a, N05 | `claude/n03-n05-release-integration` | `core/main.ts` | Enthält `codex/n05-startseite`. Fertig (6593081), mit dem neuen `main` erneut prüfen. Vor einem Update `processes.busy` statt `processes.running` prüfen. Desktop-Tests rufen danach zuerst `enterComposer` auf |
| 4 | K12a | `codex/k12-werkzeuge` | keine | Kern ohne Oberfläche. K12b bis K12d folgen |
| 5 | Upgrade-Matrix | – | – | Einmal mit der endgültigen Schemanummer der Beta 8 |
| 6 | J13, J14, J15 | `freebuff/j13-editor` und folgende | `core/main.ts`, `core/preload.ts`, `shared/api.ts`, `ui/workspace.tsx` | Nacheinander. Prüfung in der laufenden App fehlt |
| 7 | J08 | `freebuff/j08-konflikte` | `ui/workspace.tsx` | Die fehlenden Dateien sind nachgereicht, Prüfung offen |
| 8 | J12 | `freebuff/j12-projekttrennung` | 15 Dateien | Größter Eingriff, eigene Schemanummer |

**Nicht zusätzlich übernehmen:** `freebuff/local-model-discovery` und `freebuff/local-model-timeouts` sind seit Etappe 10 in `main`. `freebuff/k10-skill-editor`, `freebuff/k11-skill-auswahl`, `freebuff/j11-wissen-skills`, `freebuff/j11b-recovery` und `claude/ob03-projektgedaechtnis` stecken in J11c. `freebuff/skills-kombi-pruefstand` und `freebuff/skills-integrationspruefung` waren Prüfstände. `claude/n04-release-probe` ist ein Probelauf.

**Ohne Termin:** Echte Messungen mit lokalen Modellen brauchen eine Freigabe. Erst danach wird entschieden, ob Denktext als Fortschritt zählt (Z1). `claude/markenstrategie` kommt nur auf Wunsch der Entwickler nach `main`. `codex/strategie-roadmap` ist durch die aktuelle Roadmap überholt und noch nicht entschieden.

### J12 bis J15

- **J13 → J15:** Feste Abhängigkeit laut Aufgabenliste. J15 läuft bisher in einem eigenen Reiter, die Anbindung an den neuen Editor fehlt.
- **J13 und J14:** Keine fachliche Abhängigkeit, aber dieselben Dateien. Deshalb nacheinander.
- **J12:** Technisch unabhängig von J13 bis J15. Der Branch beruht auf einem alten Stand und verwendet Schema 5. Mit Etappe 15 gilt Schema 10, J12 braucht voraussichtlich Nummer 11. Der Branch muss zuerst `main` übernehmen, danach ist die Abnahme des Beta-Upgrades mit dem neuen Schema zu wiederholen.
- **K11 und J12:** Skills je Projekt wirken im Aufgabenformular erst, wenn dort ein Projekt bekannt ist. Das bringt J12.
- **Für J12 bis J15 fehlen** die Prüfung in der laufenden App und die Übernahme des aktuellen `main` in den Branch.

Nach jeder Integration übernehmen die übrigen Agenten `main` in ihren Branch.

## Projektgedächtnis

Jeder Agent protokolliert seine Arbeit in der Übergabedatei seiner Kennung. Daraus entsteht das gemeinsame [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Ein Zugriff auf den lokalen Vault ist dafür nicht nötig. Die offenen Punkte OB02 bis OB09 sind noch keinem Agenten zugewiesen.

## Blockaden

Hängt eine Aufgabe an einer Entscheidung, den Vorschlag in die [Übergabedatei](../uebergaben/README.md) schreiben, pushen und an einem unabhängigen Teil weiterarbeiten. Nicht in fremde Bereiche ausweichen.
