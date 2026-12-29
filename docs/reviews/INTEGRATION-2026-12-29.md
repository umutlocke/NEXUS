# Integration vom 29.12.2026

Umstellung auf parallele Entwicklung mit sechs KI-Agenten und zwei Entwicklern. Ausgangspunkt ist `main` auf bf5146a, zusammengeführt wird auf `integration/2026-12-29`. Der Status einzelner Kennungen steht nur in der [Aufgabenliste](../ki-agenten/FREEBUFF.md).

## Bestandsaufnahme

NEXUS 3 hat die Arbeit an GitHub-Actions-Lauf 19 mit bf5146a abgeschlossen. Danach wurden alle lokalen und entfernten Branches verglichen.

| Branch | Stand | Nicht in `main` | Ergebnis |
|---|---|---|---|
| `freebuff/j07-push` | 97caa6b | 3 Commits | Vollständig: Code, Tests, Dokumentation. Beruht auf 973d799, also vor M06 und D1b. Sieben Dateien mit Konflikten |
| `codex/obsidian` | 0f908d6 | 1 Commit | Vollständig: Code, Tests, Dokumentation. Beruht auf bf5146a. Konflikte nur in fünf Dokumenten |
| `codex/obsidian-sync` | a2669ba | 2 Commits | Folgt auf `codex/obsidian`. Vollständig, während der Integration veröffentlicht |
| `claude/ci-fixes-19` | bf5146a | keine | Entspricht `main` |
| `claude/n01-freigabematrix` | f54082e | keine | Vollständig enthalten |
| `brkstm-patch-1` | 8b4823d | keine | Mit Pull Request 1 übernommen |
| Nur lokal: `claude/m03-profilsicherung`, `claude/m04-geheimnisse`, `claude/m05-notstopp`, `claude/m06-inhalte`, `claude/ci-loeschtest`, `claude/m08a-stabilitaet` | | keine | Vollständig enthalten |

Beide Obsidian-Branches kamen während der Integration hinzu. Die übrigen lokalen Arbeitskopien waren ohne ungesicherte Änderungen, eine Ablage (`git stash`) gab es nicht. Der gemeinsame lokale Ordner steht auf a18dc69 und wurde nicht verändert.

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

## Obsidian

`codex/obsidian` (0f908d6) und der Folgestand `codex/obsidian-sync` (a2669ba) sind vollständig übernommen. Im Code gab es keine Überschneidung mit J07 und M03 bis M06, D1 nutzt andere Dateien. J08 ist nicht veröffentlicht und konnte nicht verglichen werden.

**Übernommen:** Export der Projektdokumente und der verknüpften Git-Chronik mit `scripts-vault.mjs`, Projektindex, Auswahl eines Notizausschnitts in NEXUS, Übergabe an Ollama oder LM Studio und der automatische Abgleich mit GitHub unter Windows (`vault-sync.mjs`). Der Abgleich liest nur, pusht nicht und führt eine feste lokale Skriptkopie aus.

| Grenze | Befund |
|---|---|
| Lokale und externe Modelle | Der Hauptprozess lehnt Codex, Claude und den Prüfmodus auch ohne Oberfläche ab. Ollama-Modelle in der Cloud werden nicht angeboten |
| Folgefragen | Eine Folgefrage kann nicht zu einem anderen Anbieter wechseln. Die Notiz selbst wird nicht erneut gesendet |
| IPC | Kein neuer Kanal, kein Dateipfad. Die Startanfrage enthält ein zusätzliches, begrenztes Textfeld |
| Rechte | Das Recht für Kontext gilt. Ohne Zustimmung startet nichts |
| Speicherung | Der Text der Notiz steht in keiner Tabelle. Die Antwort wird gespeichert und kann Inhalte wiedergeben |
| Notstopp und Sicherung | Der Auftrag läuft über den vorhandenen Weg. Beides gilt unverändert |

Beim Prüfen ergänzt:

1. **Versteckte Zeichen.** Umkehrende und unsichtbare Zeichen in einer Notiz konnten Text einschleusen, den die Auswahl nicht zeigt. Der Schutz aus M06 gilt jetzt auch hier, in der Oberfläche und im Hauptprozess.
2. **Rückfrage.** Der Dialog nannte „Frühere Nachrichten übertragen“, obwohl eine Notiz gesendet wurde. Er nennt jetzt die Obsidian-Notiz.
3. **Vault im Git-Ordner.** Der Export legte einen Vault auch innerhalb eines Repositorys an. Private Notizen hätten so in einen Commit gelangen können. Das wird jetzt abgelehnt.

`tests/vault-export.test.ts` prüft den Export an einer Kopie: Eigene Notizen, eine geänderte Startseite, frühere Stände und bearbeitete Exportdateien bleiben erhalten. Bei einer bearbeiteten Exportdatei bricht der Export ab.

Offen sind der Rest von OB02 und die Punkte OB03 bis OB09 der [Aufgabenliste](../ki-agenten/FREEBUFF.md#obsidian-als-projektgedächtnis), ein Lauf mit einem echten lokalen Modell und die Bedienung auf macOS.

## Prüfergebnisse

Geprüft wurde der Stand mit J07 und Obsidian.

| Prüfung | Ergebnis |
|---|---|
| Build und TypeScript | Bestanden |
| `npm test` unter Windows | 381 Tests in 49 Dateien bestanden, Zeitlimit 5 Sekunden je Test |
| RAM-Prüfungen | 12 bestanden |
| Oberfläche und Abläufe unter Windows | 23 von 23 Läufen bestanden: Last, Smoke, Projekte mit Push, manipulierte Inhalte, Notstopp, Sicherung, Schlüssel, Wissen, Board, Chats, lange Chats, Graph, Ergebnisse, Verbindungen, Verbrauch, Profile, Leitstand, manuelle Übergabe, Beta 5, Beta-Ablauf, Beta-Bericht, Teambereich, Obsidian |
| GitHub Actions, Windows x64 | Bestanden, einschließlich Installation und Neustart des Pakets |
| GitHub Actions, macOS x64 | Bestanden, einschließlich Paket. Erster erfolgreicher Lauf seit T1 |
| GitHub Actions, macOS arm64 | **Nicht geprüft.** GitHub stellte bei zwei Versuchen keinen Rechner bereit, wie schon in den Läufen 21 und 22 |

Die Angaben zu GitHub Actions gelten für 60802b4, [Paketlauf 52613253721](https://github.com/umutlocke/NEXUS/actions/runs/52613253721) in [Pull Request 2](https://github.com/umutlocke/NEXUS/pull/2). Danach änderten sich nur Dokumente. Die Übernahme ohne macOS arm64 hat ein Entwickler ausdrücklich freigegeben. Die 23 Oberflächenläufe fanden vor `codex/obsidian-sync` statt, danach änderte sich am Code der App nichts. Der Obsidian-Lauf wurde wiederholt.

Nicht geprüft: echte Modellaufrufe, Push zu einem echten Git-Server, mehrstündiger Dauerlauf und die Bedienung des Notstopps auf macOS.

## Projektstand

Fertig sind Git bis zum Push (J01 bis J07), Rechte und Projektgrenzen (M01, M02), Anbieterfähigkeiten und Verbrauch (K01, K02). Sicherung, Geheimnisse, Notstopp und Schutz vor manipulierten Inhalten (M03 bis M06) sind unter Windows abgenommen. Teilweise umgesetzt sind M08, K06, K13 und K15. Eine Freigabe für 1.0 ist noch nicht möglich, die Gründe stehen in der [Freigabematrix](FREIGABEMATRIX.md).

## Offene Fehler und Risiken

| Punkt | Bedeutung | Nächster Schritt |
|---|---|---|
| J08 nicht veröffentlicht | Bereits geleistete Arbeit könnte verloren gehen oder doppelt entstehen | Entwickler klären, wo sie liegt. Danach zuweisen |
| macOS arm64 | Aktueller Stand dort nicht belegt. Fehler nur auf Apple Silicon blieben unbemerkt | Lauf wiederholen. Pflicht vor einer Veröffentlichung für diese Rechner |
| Limits bei gleichzeitigen Starts | Ein Verbrauchslimit kann überschritten werden | M07b |
| Worktrees und M06 | Die Sperre für Git-Daten außerhalb des Projekts verhindert J09 zunächst | J09a, Entwurf vorher abstimmen |
| Gleiche Schemanummer in mehreren Branches | Ein Profil aus einem Branch kann im anderen unbrauchbar sein | Nur Testprofile verwenden, Nummer bei der Integration vergeben |
| Überlast bei Git-Tests | NEXUS 3 beobachtete bei extremer Last abgebrochene Tests | Beobachten. Kein pauschal höheres Zeitlimit |
| Git LFS | Projekte mit eigenen Filterprogrammen sind für Schreibzugriffe gesperrt | Freigabe je Projekt durch die Entwickler entscheiden |
| `main` ohne Schutzregeln | Direkte Pushes bleiben technisch möglich | [Empfehlung](../entwicklung/BRANCH-STRATEGIE.md#empfohlene-schutzregeln-für-main) prüfen |

## Ausgangsstand der Aufgaben

Der Merge von Pull Request 2 trägt den Tag `basis-2026-12-29`. Die sechs Aufgabenbranches beginnen genau dort. Die Commit-ID zeigt `git rev-parse basis-2026-12-29^{commit}`.

## Nächste Schritte

Die Aufgabenverteilung und die empfohlene Reihenfolge stehen in der [Koordination](../ki-agenten/KOORDINATION.md), die Startprompts in den dort verlinkten Aufträgen. Kein Agent beginnt ohne Freigabe eines Entwicklers.
