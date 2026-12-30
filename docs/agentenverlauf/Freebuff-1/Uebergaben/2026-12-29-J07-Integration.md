---
typ: uebergabe
titel: "J07 · Übergabe an die Integration"
von: Freebuff-1
an: Integrationsverantwortlicher
datum: 2026-12-29
status: integriert
kennung: J07
branch: freebuff/j07-push
commit: 97caa6b51b4dd02fd3d7d3020a5536867ec9bb42
erstellt: 2026-12-29
aktualisiert: 2026-12-29
quellen:
  - "Chatverlauf Freebuff-1, 29.12.2026 18:19–18:23 UTC"
  - "docs/reviews/INTEGRATION-2026-12-29.md"
tags:
  - nexus
  - agentenverlauf
  - freebuff-1
  - uebergabe
  - j07
---
# J07 · Übergabe an die Integration

**Status:** erledigt; Integration durch einen anderen Agenten am 29.12.2026 erfolgt. Dieses Dokument hält die Übergabe und das Ergebnis fest.

## Ausgangsstand bei der Übergabe (29.12.2026, 18:23 UTC)

| Punkt | Wert |
|---|---|
| Branch | `freebuff/j07-push` |
| Basis | [973d79916e31](https://github.com/umutlocke/NEXUS/commit/973d79916e3191744d2fe2309242de5b7526cc62) · [[Git-Verlauf/973d79916e31]] (M05, D1a) |
| Kopf | [97caa6b51b4d](https://github.com/umutlocke/NEXUS/commit/97caa6b51b4dd02fd3d7d3020a5536867ec9bb42) · [[Git-Verlauf/97caa6b51b4d]] |
| Code/UI/Shared | [34e996e60874](https://github.com/umutlocke/NEXUS/commit/34e996e60874a88d52de87997ee6eba5f41fed77) · [[Git-Verlauf/34e996e60874]] |
| Tests | [020e0263b205](https://github.com/umutlocke/NEXUS/commit/020e0263b205f93a17a0788618c1cb750e74ded3) · [[Git-Verlauf/020e0263b205]] |
| Doku | [97caa6b51b4d](https://github.com/umutlocke/NEXUS/commit/97caa6b51b4dd02fd3d7d3020a5536867ec9bb42) · [[Git-Verlauf/97caa6b51b4d]] |
| Umfang | 25 Dateien (19 geändert, 6 neu), 3 Commits vor 973d799, 0 dahinter |
| Baum | `53bf85fa06ae54741274a998d888e306f9d3943c` (gleich wie lokaler Snapshot `d7c033fac252` auf dem lokalen Branch; Snapshot nicht auf GitHub) |
| Tests | Build und 345 Tests in 44 Dateien; `tests/project-ui.mjs` unter Xvfb bestanden |
| R7 | `teilweise`; macOS-Wiederholung offen |

Die Synchronisierung mit `main` war auf Wunsch des Benutzers gestoppt worden. Zuvor waren die Remote-Stände 72ec82b (M03c bis K15a), 7889220 (M08a) und 973d799 (M05, D1a) in den Arbeitsstand übernommen worden; 474c7d2 war der erste Stand. J07 war zu diesem Zeitpunkt 100 % umgesetzt; der Gesamtstand inklusive R7-Mac-Prüfung wurde mit etwa 95 % angegeben. Kein Force-Push; ZIP-Fallback nicht nötig.

## Hinweise für die Zusammenführung (zum Zeitpunkt der Übergabe)

- **M05/M06:** J07 war vor M05/M06 begonnen. Die ausgelagerten Git-Netzfunktionen in `core/git-remote.ts` mussten die Prüfungen aus M06 (`inspect`, `gitProgram`, `requireInside`), die Notstopp-Wächter (`processes.guard()`, `processes.spawn` mit `network`) und den `starting`-Eintrag für `git-push` erhalten. `git-push` steht in `core/main.ts` in `starting`.
- **`descends` in `core/processes.ts`:** Die J07-Fassung rundete `began` auf volle Sekunden ab (Linux-Fix). Die Fassung von `main` (9337191) ist zu bevorzugen, weil das Abrunden den Schutz gegen wiederverwendete Prozess-IDs unter Windows lockert und `ps` unter Linux laut J06-Übergabe in 2 von 20 Fällen mehr als eine Sekunde zurückliegen kann. Die Fassung von `main` wurde bei der Integration beibehalten.
- **Git-Tests:** Neue Tests in `tests/clone.test.ts` mit lokalem Bare-Remote; Zeitlimit 5 s je Test beibehalten, `remoteFixture()` verwenden. Keine Modell- oder Live-Aufrufe.
- **Schutzprüfungen:** `receivepack`, `pushurl` und unsichtbare Zeichen in Commit-Nachrichten waren beim Übergabestand noch nicht abgedeckt; sie wurden bei der Integration gefunden und behoben.

## Ergebnis der Integration (durch andere Beteiligte)

- [0e355397470c](https://github.com/umutlocke/NEXUS/commit/0e355397470cdf1695f042819d1d692b3a234704) · [[Git-Verlauf/0e355397470c]]: J07 (97caa6b) mit `main` (bf5146a, M06) zusammengeführt. Dabei wurden drei Fehler im Push behoben und mit je einem neuen Test in `tests/hostile-git.test.ts` abgesichert:
  1. `remote.origin.receivepack` aus der Projektkonfiguration wurde beim Push ausgeführt → solche Projekte werden jetzt abgelehnt.
  2. Mit `pushurl` ging der Push an eine andere Adresse als bestätigt → Vorschau, Bindung und Kontrolle nutzen das tatsächliche Push-Ziel; mehrere Ziele werden abgelehnt.
  3. Unsichtbare Zeichen in Commit-Nachrichten verfälschten die Vorschau → sie werden sichtbar ersetzt.
- Die Netzfunktionen prüfen die Projektkonfiguration jetzt für Anzeige, Abrufen, Übernahme, Push-Vorschau und Push; die Prüfung auf verknüpfte Ordner beim Fast-forward wurde in den ausgelagerten Code übernommen.
- Die spätere Integration umfasste außerdem Regeln und Branch-Strategie ([b2b619d8b4ae](https://github.com/umutlocke/NEXUS/commit/b2b619d8b4ae32eb95482ab9c70b87f6996c4fa6) · [[Git-Verlauf/b2b619d8b4ae]]), Obsidian-Anbindung ([4cf06a8e0012](https://github.com/umutlocke/NEXUS/commit/4cf06a8e0012698bfde84c82b71e02b7c42addd8) · [[Git-Verlauf/4cf06a8e0012]]) und automatischen Abgleich ([60802b4b3dc0](https://github.com/umutlocke/NEXUS/commit/60802b4b3dc077ee26f2d460a1b84bc289c3b89b) · [[Git-Verlauf/60802b4b3dc0]]).
- Pull Request #2 wurde mit [1b2f06a08466](https://github.com/umutlocke/NEXUS/commit/1b2f06a08466865d04d24885e10e315c9e15215f) · [[Git-Verlauf/1b2f06a08466]] nach `main` übernommen.
- Laut [Integrationsbericht](../../../reviews/INTEGRATION-2026-12-29.md): Build und 381 Tests in 49 Dateien unter Windows, 12 RAM-Prüfungen, 23 von 23 Oberflächenläufen; GitHub Actions Windows x64 und macOS x64 bestanden (einschließlich Paket), macOS arm64 nicht geprüft (zwei Versuche ohne Rechner; Entwicklerfreigabe für die Übernahme). J07 steht in `main` auf `fertig`.

## Offen

- R7-Mehrfachprüfung unter macOS; siehe [[Uebergaben/2026-12-29-R7-macOS]].
- Der Branch `freebuff/j07-push` steht unverändert auf 97caa6b. Aufräumen oder Löschen entscheiden die Verantwortlichen.
- J07-Grenzen: kein Force-Push, keine Konfliktlösung, keine Remote-Branchliste, kein Prune, keine Tags; nur lokales Bare-Remote getestet.

## Querverweise

- [[Aufgaben/J07]] · [[CHRONIK#29.12.2026 · J07 Push]] · [[FEHLER-UND-LOESUNGEN#F-14 · J07 · Schutzlücken und drei Fehler bei der Integration mit M06]]
