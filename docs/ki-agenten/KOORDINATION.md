# Koordination der parallelen Entwicklung

Sechs Agenten und zwei Entwickler arbeiten gleichzeitig. Diese Datei regelt Zuständigkeiten und Reihenfolge. Status und Abnahmekriterien stehen nur in [FREEBUFF.md](FREEBUFF.md), die Regeln in [AGENTS.md](../../AGENTS.md), der Ablauf mit Git in der [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Zuständigkeiten

| Agent | Branch | Kennung | Auftrag |
|---|---|---|---|
| Codex | neuer Branch von `main` | Vergabe durch die Entwickler | K03, K04 und K05 sind integriert, [bisheriger Auftrag](AUFTRAG-CODEX.md) |
| Freebuff 1 | `freebuff/j12-projekttrennung` | J12 | [Bisheriger Auftrag zu J09](AUFTRAG-FREEBUFF-1.md). J09 ist bis auf die Anbindung an Aufträge integriert |
| Freebuff 2 | Vergabe durch die Entwickler | J08 | [Bisheriger Auftrag](AUFTRAG-FREEBUFF-2.md). J10 ist teilweise integriert, für J08 fehlen zwei Quelldateien |
| Claude 1 | `integration/2026-12-30` | Integration | [Bericht](../reviews/INTEGRATION-2026-12-30.md). M07 ist integriert |
| Claude 2 | `claude/m08e-abschlussmessung` | M08 | [Langzeitstabilität](AUFTRAG-CLAUDE-2.md). Bereit zur Integration |
| Claude 3 | neuer Branch von `main` | Vergabe durch die Entwickler | L01, L03 und L11 sind integriert, [bisheriger Auftrag](AUFTRAG-CLAUDE-3.md) |

Den Integrationsverantwortlichen benennen die beiden Entwickler ausdrücklich, jeweils für eine Integration. Ohne diesen Auftrag führt kein Agent etwas nach `main` zusammen. Ein Agent beginnt erst, wenn ein Entwickler ihn startet.

## Abhängigkeiten

| Kennung | Voraussetzung | Erfüllt | Wirkt auf |
|---|---|---|---|
| J09 | M01, M02, J05 | ja | Parallele Agenten. Die Anbindung an Aufträge ist seit der Integration von M07 möglich |
| J10 | keine | ja | J11 |
| M08 | M08a | ja | Abschlussmessung nach der Integration von M07, also auf `main` |
| K14, O01 bis O04 | M07 | ja | Neue Aufträge über die Warteschlange einreihen |

**J08 (Konflikte)** ist nicht integriert. Auf dem Branch fehlen `core/git.ts` und `tests/git.test.ts`, Freebuff 2 stellt sie bereit, siehe [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md). J09 setzt J08 nicht voraus, darf aber selbst keine Konflikte lösen.

## Berührungspunkte

| Stelle | Beteiligt | Regelung |
|---|---|---|
| `core/runner.ts`, `core/chat.ts`, `core/harness.ts`, `core/bus.ts` | M07 | M07 ist integriert. Änderungen vorher abstimmen |
| `core/providers.ts`, `shared/capabilities.ts`, `shared/models.ts` | K03 bis K05 | K03 bis K05 sind integriert. Die Signatur von `Providers.invoke` bleibt stabil, weil M07 darauf aufbaut |
| `core/usage.ts` | M07, K03 | M07 ändert Grenzen und Reservierung. K03 liefert nur Messwerte über den vorhandenen `report` |
| `core/git.ts`, `core/git-remote.ts`, `core/clone.ts` | J09 | J09 ist integriert. J08 ändert `core/git.ts`, J10 liest das Manifest über die Projektgrenzen, nicht über Git |
| `core/projects.ts` | J10, J09 | J10 ist integriert und ergänzt die Projektkennung. J09 registriert Worktrees nicht als normales Projekt, ohne es abzustimmen |
| `ui/workspace.tsx` | J09, J10 | Je ein eigener Bereich in eigener Datei, hier nur die Einbindung |
| `ui/vault.tsx`, `vault` in `shared/api.ts` und `core/harness.ts` | M07, K03 | Notizen gehen nur an lokale Modelle und werden nicht gespeichert. Das gilt auch für Warteschlange, Wiederholung und neue Anbieter |
| `ui/app.tsx` | M08, J12 | L01, L03, L11 und K05 sind integriert. Hier nur einbinden, Inhalte in eigene Dateien |
| `core/tasks.ts` | M08 | M07 ist integriert. M08 darf Befund D4 jetzt angehen |
| `core/schema.ts` | alle | Nummer nach der [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien) |

## Empfohlene Reihenfolge der Integration

1. **J10** und **K03**. Beide sind weitgehend abgeschlossen in eigenen Dateien. K03 ist in `main`, J10 auch.
2. **M07**. Ändert den Kern der Ausführung und sollte nicht lange getrennt bleiben.
3. **J09**, danach die Anbindung von Worktrees an Aufträge.
4. **L01** mit den dann vorhandenen Anbietern.
5. **M08** mit der Abschlussmessung auf dem gemeinsamen Stand. Einzelne Verbesserungen können früher kommen.

Nach jeder Integration übernehmen die übrigen Agenten `main` in ihren Branch.

## Projektgedächtnis

Jeder Agent protokolliert seine Arbeit in der Übergabedatei seiner Kennung. Daraus entsteht das gemeinsame [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Ein Zugriff auf den lokalen Vault ist dafür nicht nötig. Die offenen Punkte OB02 bis OB09 sind noch keinem Agenten zugewiesen.

## Blockaden

Hängt eine Aufgabe an einer Entscheidung, den Vorschlag in die [Übergabedatei](../uebergaben/README.md) schreiben, pushen und an einem unabhängigen Teil weiterarbeiten. Nicht in fremde Bereiche ausweichen.
