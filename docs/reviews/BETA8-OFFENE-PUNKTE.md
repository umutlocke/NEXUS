# Offene Punkte vor der Umstrukturierung

Stand `a87c844` (Beta J5), erfasst am 27.12.2026, bevor Dateien verschoben wurden. Alles hier bestand schon vorher. Neue Fehler durch die Umstrukturierung stehen getrennt im [Bericht](../planung/UMSTRUKTURIERUNG.md).

## Korrekturpunkte R1 bis R7 aus dem Codex-Review

Codex hat zu Beta 8 bis J05 sieben Korrekturpunkte gemeldet. **Ihr Inhalt liegt nicht im Repository.** Weder Dokumente noch Commit-Texte nennen sie. Bitte den Reviewtext hier eintragen, damit alle Agenten mit derselben Fassung arbeiten. Die Umstrukturierung bearbeitet keinen dieser Punkte.

| Kennung | Stand | Befund | Betroffene Dateien |
|---|---|---|---|
| R1 | offen | Text aus dem Codex-Review fehlt | |
| R2 | offen | Text aus dem Codex-Review fehlt | |
| R3 | offen | Text aus dem Codex-Review fehlt | |
| R4 | offen | Text aus dem Codex-Review fehlt | |
| R5 | offen | Text aus dem Codex-Review fehlt | |
| R6 | offen | Text aus dem Codex-Review fehlt | |
| R7 | offen | Text aus dem Codex-Review fehlt | |

## Weitere Befunde

| Kennung | Befund |
|---|---|
| V1 | Arbeitsliste, Entwicklungsplan und Freebuff-Starttext verwiesen weiter auf J01, obwohl J01 bis J05, M01 und M02 als fertig eingetragen sind. In S4 korrigiert. |
| V2 | Die Bedienung von Beta 8 (Git, Klonen, Rechte, Branches) steht in der Anleitung zu Beta 7. Eine eigene Anleitung fehlt. |
| V3 | `package.json` nennt noch 0.9.0-beta.7. Für Beta 8 gibt es weder Paketlauf noch Upgrade-Test. |
| V4 | Vier Abhängigkeiten stehen auf `latest`: lucide-react, playwright, vite und vitest. Reproduzierbar ist nur `npm ci` mit der Sperrdatei. |
| V5 | Die Oberflächentests für J02 bis J05 liefen laut Protokoll bisher mangels Display nicht. Der Lauf unten holt das unter Linux nach. Windows und macOS stehen aus. |

## Ausgangsmessung

Linux x64, Installation mit `npm ci`. Build und Vitest unter Node 22.24, Oberflächentests unter Node 26.15 mit virtuellem Display und abgeschalteter Chromium-Sandbox. Keine Modellaufrufe.

| Prüfung | Ergebnis |
|---|---|
| `npm run build` | bestanden |
| `npm test` | 207 Tests in 29 Dateien bestanden |
| smoke, memory-ui, board-ui, chat-ui, graph-ui, dashboard-ui | bestanden |
| profiles-ui, project-ui, beta-run, beta-ui, beta5-ui, manual-ui | bestanden |
| load | bestanden |

smoke und project-ui überschritten im ersten Lauf die eigene Zeitgrenze von 75 beziehungsweise 80 Sekunden. Die Wiederholung bestand, project-ui brauchte dabei rund zwei Minuten.
