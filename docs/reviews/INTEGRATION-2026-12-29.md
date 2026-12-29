# Integration vom 29.12.2026

Umstellung auf parallele Entwicklung mit sechs KI-Agenten und zwei Entwicklern. Ausgangspunkt ist `main` auf bf5146a, zusammengeführt wird auf `integration/2026-12-29`. Der Status einzelner Kennungen steht nur in der [Aufgabenliste](../ki-agenten/FREEBUFF.md).

## Bestandsaufnahme

NEXUS 3 hat die Arbeit an GitHub-Actions-Lauf 19 mit bf5146a abgeschlossen. Danach wurden alle lokalen und entfernten Branches verglichen.

| Branch | Stand | Nicht in `main` | Ergebnis |
|---|---|---|---|
| `freebuff/j07-push` | 97caa6b | 3 Commits | Vollständig: Code, Tests, Dokumentation. Beruht auf 973d799, also vor M06 und D1b. Sieben Dateien mit Konflikten |
| `claude/ci-fixes-19` | bf5146a | keine | Entspricht `main` |
| `claude/n01-freigabematrix` | f54082e | keine | Vollständig enthalten |
| `brkstm-patch-1` | 8b4823d | keine | Mit Pull Request 1 übernommen |
| Nur lokal: `claude/m03-profilsicherung`, `claude/m04-geheimnisse`, `claude/m05-notstopp`, `claude/m06-inhalte`, `claude/ci-loeschtest`, `claude/m08a-stabilitaet` | | keine | Vollständig enthalten |

Alle fünf lokalen Arbeitskopien waren ohne ungesicherte Änderungen, eine Ablage (`git stash`) gab es nicht. Der gemeinsame lokale Ordner steht auf a18dc69 und wurde nicht verändert.

| Kennung | Commits in `main` |
|---|---|
| M03 | 9612f0d, 474c7d2, b94a94f |
| M04 | af55618, 72ec82b, 44c9e1e |
| M05 | 973d799, 9337191 |
| M06 | 30a831e, b829de9 |
| M08a, D1 | c342643, 7889220, 957e816, 85fa43f, 4828aea |
| K01 | 1b7aed6, 12ff2da |
| K02 | a06573d, fd90b22, 400633c |
| K06a, K13a, K15a | ae4d7b3, 8387ac6, a18dc69 |

**J08 ist nicht veröffentlicht.** Auf GitHub gibt es weder einen Branch noch einen Commit dazu, und auch in den lokalen Arbeitskopien ist nichts zu finden. Falls die Arbeit auf einem anderen Rechner oder in einer Freebuff-Sitzung liegt, muss sie dort zuerst gesichert werden.

## Zusammenführung von J07

J07 verlagert die Netzwerkfunktionen aus `core/git.ts` nach `core/git-remote.ts`. Diese Aufteilung bleibt. Die Schutzmaßnahmen aus M06 fehlten dort, weil J07 vorher begonnen wurde.

| Stelle | Entscheidung |
|---|---|
| Prüfung der Projektkonfiguration | Gilt jetzt für Anzeige, Abrufen, Übernahme, Push-Vorschau und Push |
| Verknüpfte Ordner beim Fast-forward | Prüfung aus M06 in den ausgelagerten Code übernommen |
| Erkennung übrig gebliebener Prozesse | Fassung von `main` (9337191). Die Fassung aus J07 hätte die Grenze auch unter Windows gelockert |
| Freigabedialog | Text aus J07, steuernde Zeichen im Pfad bleiben sichtbar wie in M06 |
| Changelog, Übergabe, Umsetzung | Archivierung aus J07 und die neuen Einträge von `main` übernommen, kein Eintrag entfallen |

Beim Prüfen fielen drei Fehler im Push auf. Je ein Test in `tests/hostile-git.test.ts` schlug vorher fehl und besteht jetzt:

1. **Fremdes Programm.** `remote.origin.receivepack` aus der Projektkonfiguration wurde beim Push ausgeführt. NEXUS lehnt solche Projekte jetzt ab.
2. **Anderes Ziel.** Mit `pushurl` ging der Push an eine andere Adresse als bestätigt. Vorschau, Bindung und Kontrolle nutzen jetzt das tatsächliche Push-Ziel. Mehrere Ziele werden abgelehnt.
3. **Unsichtbare Zeichen** in Commit-Nachrichten konnten die Vorschau verfälschen. Sie werden jetzt sichtbar ersetzt.
