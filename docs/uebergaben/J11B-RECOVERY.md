# J11B-RECOVERY · Wiederherstellung der J11b-Quellen und Austauschtests

Branch: `freebuff/j11b-recovery` · Prüfstand: `freebuff/skills-kombi-pruefstand` (`737f873…`)
Vorschlag für den Status: Recovery abgeschlossen; bereit zur Integration; keine Änderung an `main`
Übergabe an: Claude NEXUS 1 · Abstimmung offen mit: Claude NEXUS 1 und 2 (`core/backup.ts`)

## Ergebnis in Kürze

1. Der funktionierende Prüfstand ist auf dem eigenen Branch `freebuff/skills-kombi-pruefstand` gesichert
   (GitHub-Commit `737f873b024b952ec50f9a7de4e091d7eb1a506f`, Tree
   `0458e6198dca3637d5543917b760b17bb0ea1a9d`, Parent `main` `6ef8df2…`). Der Remote-Tree ist mit dem
   lokalen Prüfstand identisch (Diff leer).
2. Die J11b-Quelldateien sind vollständig im Branch enthalten. Die Herkunft ist unten mit Blob-IDs belegt.
3. Die fehlenden J11a-Tests `tests/exchange.test.ts` und `tests/exchange-safety.test.ts` sind aus der
   ursprünglichen Freebuff-2-Arbeitskopie wiederhergestellt (8 Tests). Eine Katalogerwartung wurde an
   die neun mit K10 gebündelten Skills angepasst; die Sicherheitsaussage bleibt gleich.
4. Keine bereits integrierte Funktion geht verloren: `main` `6ef8df2…` ist Vorfahr des Branches, es gibt
   keine Löschungen gegenüber `main`, Build und vollständiger Testlauf sind bestanden.
5. Die Zusammenarbeit von J11, K10, K11 und OB03 ist geprüft und unten als Matrix dokumentiert.
6. `exchange-state.json` wird von `core/backup.ts` nicht gesichert. Ein Änderungsvorschlag liegt unten
   zur Abstimmung vor. **`core/backup.ts` wurde nicht geändert.**

## Phase 1 · Prüfstand gesichert

| Gegenstand | Wert |
|---|---|
| Branch | `freebuff/skills-kombi-pruefstand` |
| GitHub-Commit | `737f873b024b952ec50f9a7de4e091d7eb1a506f` |
| Tree | `0458e6198dca3637d5543917b760b17bb0ea1a9d` |
| Parent | `main` `6ef8df2984c9831c04b130f779a2e6e998a07d55` |
| Lokaler Prüfstand | Worktree `.probe/kombi`, Branch `probe/skills-kombi`, Commit `4bae751` (gleicher Tree) |
| Umfang | 61 Pfade im Prüfstand-Baum; Inhalt = `main` + K11 (enthält K10) + J11 + J11b + OB03 + K05-Korrektur + Probetest |

Prüfung: `git fetch origin freebuff/skills-kombi-pruefstand`, Tree-Vergleich
(`remote=0458e619…`, `local=0458e619…`, `git diff` leer). `main` stand zu diesem Zeitpunkt auf `6ef8df2…` und wurde von uns nicht geändert; im Lauf der Arbeit rückte `main` auf `74a51f6…` vor (siehe Nachtrag).

## Phase 2 · Wiederhergestellte Quellen und Tests

### J11b-Quellen aus `j11b-code.patch.gz.b64.part0/1`

Herkunft: Branch `freebuff/j11-wissen-skills` (`c09d332…`), Datei
`docs/agentenverlauf/Freebuff-2/Anhang/j11b-code.patch.gz.b64.part0` und `.part1`.
Entpackt mit `cat …part* | base64 -d | gzip -dc > j11b-code.patch`.
SHA-256 des Patches: `38589d555ffa24e444f969613585aae9f3dddb327277a527424d22e658d8575b`
(stimmt mit `J11-SICHERUNG.md` überein). Die acht Ziel-Blobs des Patches stimmen mit den acht
J11b-Dateien der ursprünglichen Freebuff-2-Arbeitskopie überein (Git-Blob-IDs der Patchköpfe).

| Datei | Ziel-Blob im Patch | Blob im Recovery-Branch | Abweichung und Grund |
|---|---|---|---|
| `core/main.ts` | `caebf350d1d63eae41b67b878b91c5b7c4d07064` | `465de7a101265851297e4ca3fc3dfba660217282` | additiv zusammengeführt: main-Anteile (L03/L11, J10, K05) + K11 (`SkillLibrary`, Aufgabenkontext) + J11b (`Exchange`, IPC-Kanäle) |
| `core/preload.ts` | `27701c50f577cd64990761301c30c94523744ce0` | `00f280c4d0baac270a774732f9b381548c2540a8` | additiv: Methoden aus main/J10/L03/L11 und J11b-Austauschmethoden |
| `shared/api.ts` | `97af73bf3e2190406daa7af936fee70630a382a1` | `58834a9eb86d5112c452e6b776b2e3a67a81df04` | `Bridge extends ProjectApi, ManifestApi, SkillApi, ExchangeApi` |
| `ui/exchange.css` | `aa69187c26ffb904404fca2741e5f369f000a80c` | `aa69187c26ffb904404fca2741e5f369f000a80c` | identisch mit dem Patchziel |
| `ui/exchange.tsx` | `92028a2417523370ea316f892afd8686ec860bf2` | `92028a2417523370ea316f892afd8686ec860bf2` | identisch mit dem Patchziel |
| `ui/library.tsx` | `ab4c419e5ddc90a50ac55c503acb208dce582d88` | `ab4c419e5ddc90a50ac55c503acb208dce582d88` | identisch mit dem Patchziel |
| `ui/skills.tsx` | `1fb9aa69098750a7295bac2ce426ec47ecd04307` | `3307981e893b730680da7e545f3924fc79258d79` | additiv: K11-Auswahlknopf und J11b-Austauschknopf mit Dialogen und Zustand |
| `ui/workspace.tsx` | `7cb27108b0c8881fba467317703a5a270edf4adc` | `f3d54f129b27201a2ee8e564c3e20b9dca9c0e18` | additiv: Reiter aus main/L03 und K11 sowie Reiter `exchange` |

Der Patch wurde mit `git apply --3way` auf die Kombination `main` + K11 + J11 + OB03 angewendet.
Die vier Konfliktdateien (`core/main.ts`, `shared/api.ts`, `ui/skills.tsx`, `ui/workspace.tsx`) wurden
additiv gelöst: kein J11b-Anteil entfällt, kein main-, K11- oder OB03-Anteil entfällt. `core/preload.ts`
löste sich ohne Konflikt und enthält beide Seiten.

Weitere Quellen im Branch, die zu J11/K10/K11/OB03 gehören:

| Bereich | Dateien und Blob-IDs (Auswahl) |
|---|---|
| J11a | `shared/exchange.ts` `6c9b5275…`, `core/exchange.ts` `6ad42615…`, `core/exchange-state.ts` `abb94662…`, `core/memory.ts` (main + J11) |
| K10 (in K11 enthalten) | `core/skill-library.ts` `34dfb6b8…`, `shared/skill-editor.ts`, `ui/skill-library.tsx`, `ui/skill-library.css`, sechs neue mitgelieferte Skills unter `skills/` |
| K11 | `shared/skill-selection.ts`, `ui/skill-selection.tsx`, `ui/skill-selection.css`, `core/runner.ts`, `shared/plan.ts`, `shared/tasks.ts`, `ui/board.tsx`, `skills/{math,review,summary}/SKILL.md` |
| K05-Korrektur (in der Probe ergänzt) | `shared/skills.ts` `35f17511…`, `ui/skill-library-utils.tsx` `fa62fee5…`; `shared/skill-selection.ts` aus K11 |
| OB03 | `project-memory.mjs`, `project-memory-data.mjs`, `vault-sync.mjs`, `install-vault-sync.ps1`, `tests/project-memory.test.ts`, Doku unter `docs/agentenverlauf/Claude-2/` |

### J11a-Tests aus der ursprünglichen Arbeitskopie

Herkunft: ursprüngliche Freebuff-2-Arbeitskopie im Chat-Wurzelordner dieser Cloud-Umgebung
(Importstand des Cloud-Projekts). Die Dateien liegen in keinem Git-Ref auf GitHub. Laut
`J11-SICHERUNG.md` sollten sie in `j11a-nachweis.patch.gz.b64.part*` liegen (SHA-256
`132e35d44b82dd70a223424c97b99523a0e8d4c11dea353008a31b198e12deaf`). Diese Beilage existiert auf
GitHub nicht (in keinem Branch und keinem Ref). Die Dateien sind deshalb aus der Arbeitskopie
übernommen. Ihr Inhalt ist über SHA-256 und Git-Blob-ID belegt.

| Datei | SHA-256 (Original) | Blob (Original) | Größe / Zeitstempel | Tests | Im Branch |
|---|---|---|---|---|---|
| `tests/exchange.test.ts` | `ae3190aaa173c8ce786fc4e56d7b551ab8912b9b10177dce5b76a932845a9ab8` | `59f79d0e99cc1b732a17b1ec1016a399baf96da5` | 16204 B, 2026-12-30 18:41:49 UTC | 4 | unverändert |
| `tests/exchange-safety.test.ts` | `cd0d0ce541727c5bb1f9f1c9e4917d22fc00079bc101c5847249eeda67109925` | `f40350499ff45a30f2dadd1d7b5e9c14d49453b6` | 9623 B, 2026-12-30 18:41:50 UTC | 4 | eine Erwartung an K10 angepasst |

**Anpassung in `tests/exchange-safety.test.ts`:** Der Test
„liefert weiterhin nur den geprüften Anwendungskatalog und keine importierten Anweisungen an den Lauf“
erwartete den Laufzeitkatalog `['math', 'review', 'summary']`. Mit K10 enthält der gebündelte Katalog
neun Skills (`code-review`, `fehleranalyse`, `math`, `projektdokumentation`, `projektplanung`, `qualitaetskontrolle`, `review`, `summary`, `uebersetzung`). Die Erwartung prüft jetzt diese neun IDs
vor und nach dem Import. Die Sicherheitsaussage bleibt: importierte Skill-Daten erscheinen nicht im
Laufzeitkatalog; der Text von `summary` bleibt der gebündelte Text. Neue Werte:
SHA-256 `b0faa087530dccf2c963112183cf4e3f11317a84ea6e513d6c8c9c3119bbb9d7`, Blob
`925c228b1c37c29f07f30915f82b7667ed654842`.

Weitere Testdatei: `tests/zz-skills-integration-probe.test.ts` aus dem Prüfstand wurde in
`tests/skills-exchange-integration.test.ts` umbenannt (Inhalt unverändert, 11 Tests, Blob
`9c4248fd4526aa8f7dcb8748c77eb309f02c3b4a`, SHA-256
`ea5f9748f65285081ab1e68a1e598a73237dfb7d9fe68b775800d74406105357`).

## Phase 3 · Integrität, Erhalt und Zusammenarbeit

### Prüfung auf Verlust integrierter Funktionen

- `git merge-base --is-ancestor 6ef8df2984c9831c04b130f779a2e6e998a07d55 HEAD` → ja.
- `git diff --name-status 6ef8df2 HEAD | grep '^D'` → leer, keine Löschung gegenüber `main`.
- Umfang gegenüber `main` (Code-Commit `16814ceb…`): 63 Dateien, 46 neu, 17 geändert.
- `npm run build` → bestanden (Exit 0).
- Gezielter Lauf über 10 Dateien (`exchange`, `exchange-safety`, `skill-library`, `skill-selection`,
  `skills`, `runner`, `project-memory`, `vault-sync`, `backup`, `skills-exchange-integration`):
  **103/103 bestanden**.
- Vollständiger Lauf `npx vitest run --testTimeout=60000` am 01.01.2027:
  **66 Dateien, 592 bestanden, 1 übersprungen (593)**, Exit 0. Der übersprungene Test ist der bekannte
  plattformabhängige Test in `tests/hostile-git.test.ts`.
- `core/backup.ts` ist gegenüber `main` unverändert.

### Zusammenarbeit J11, K10, K11 und OB03

| Prüfpunkt | Ergebnis | Nachweis / Grenze |
|---|---|---|
| J11 mit K10/K11 | Austausch-Oberfläche, IPC und `Exchange` sind verdrahtet; Wizard- und Dialogteile liegen additiv nebeneinander | Build; `skills-exchange-integration.test.ts` 11/11; `exchange.test.ts` 4/4 |
| Austausch-Sicherheit | Rechte, fremde Felder, Chats, Schlüsselformen, Prüfsummen, Projektbindung und beschädigter Bestand werden abgewiesen; Laufzeitkatalog bleibt auf gebündelte Dateien begrenzt | `exchange-safety.test.ts` 4/4 |
| K10-Bibliothek | Eigene Skills, Zustand, Verlauf und Katalog wirken; K11 baut darauf auf | `skill-library.test.ts`, `skill-selection.test.ts`, `runner.test.ts` bestanden |
| K05-Anbieter `compatible` | In der Kombination in drei Dateien ergänzt; ohne Korrektur schlägt der Build fehl | `shared/skills.ts`, `shared/skill-selection.ts`, `ui/skill-library-utils.tsx` |
| OB03 Projektgedächtnis | Unabhängig von Skills und Austausch; Tests bestanden; `vault-sync.mjs` und Installationsskript nur von OB03 geändert | `project-memory.test.ts`, `vault-sync.test.ts` |
| Offener Kopplungspunkt J11/K10 | Die J11-Verdrahtung liest den Katalog über `catalog(skillRoot)`. Eigene K10-Skills und importierte Skills erscheinen deshalb nicht im Austauschinventar. Das ist eine bewusste Grenze der J11-Vorlage, keine Regression. | Empfehlung: bei späterer Änderung `skillLibrary.runtime().skills` anbinden oder Grenze so freigeben |
| Oberfläche | Nur gebaut und typgeprüft; in der Linux-Cloud nicht in Electron ausgeführt | Sichtprüfung auf Windows/macOS ausstehend |
| Modellaufrufe / Nutzerprofile | Keine echten Modellaufrufe; keine Nutzerprofile verändert | – |

## Phase 4 · Fehlende Sicherung von `exchange-state.json`

### Befund

| Datei | Speicherort | Gesichert durch `core/backup.ts`? |
|---|---|---|
| `nexus.sqlite` | Profilordner | ja (`saveProfile`, `verifyProfile`, `restoreProfile`) |
| `exchange-state.json` | Profilordner, `ExchangeStore` | **nein** |
| `skill-state.json` | Profilordner, `SkillLibrary` | **nein** |
| `skills/`, `skill-archive/`, `skill-history/` | Profilordner, `SkillLibrary` | **nein** |

Belege im Quelltext:

- `core/backup.ts`: Das Manifest enthält nur `nexus.sqlite` (Bytes, SHA-256, Schema). `saveProfile`
  kopiert nur die Datenbank und schreibt `manifest.json`. `verifyProfile` prüft Manifest und Datenbank.
  `restoreProfile` kopiert nur `nexus.sqlite` in einen neuen Ordner. `backupBeforeUpgrade` nutzt
  `saveProfile`.
- `core/exchange-state.ts`: `ExchangeStore` legt `exchange-state.json` beim ersten Zugriff im Profilordner
  an (Rechte 0600, atomares Schreiben, höchstens 5 MiB, strenges Schema). Die Datei enthält die
  Installationskennung (`installation`), Herkunftsangaben und alle importierten Skill-Fassungen.
- `core/skill-library.ts` und `shared/skill-editor.ts`: `SkillLibrary` nutzt `skill-state.json`,
  `skills/`, `skill-archive/` und `skill-history/` im Profilordner (Rechte 0600).

Folge: Nach einer Wiederherstellung aus einer Sicherung fehlt `exchange-state.json` im neuen Profil.
`ExchangeStore` legt dann eine neue Datei mit neuer Installationskennung an. Die Kennung geht verloren;
Duplikaterkennung und Herkunft gegenüber anderen Installationen passen nicht mehr, importierte
Fassungen fehlen. Eigene Skills, ihre Sperrliste und ihr Verlauf fehlen ebenfalls. Die Datenbank bleibt
unberührt; ein Schaden an `nexus.sqlite` entsteht nicht.

### Änderungsvorschlag für `core/backup.ts` (zur Abstimmung, nicht angewendet)

Abstimmung nötig mit Claude NEXUS 1 und Claude NEXUS 2, weil dort parallele Upgrade-Arbeiten an
`core/backup.ts` und `core/schema.ts` laufen. **Der Branch ändert `core/backup.ts` nicht.**

Vorschlag in zwei Schritten (getrennte Commits, je mit eigener Freigabe):

1. **Schritt 1 · nur `exchange-state.json`**
   - Manifest um ein optionales Feld `files: [{ path, bytes, sha256 }]` erweitern. `path` ist auf die
     feste Liste erlaubter Profildateien begrenzt (zuerst nur `exchange-state.json`).
   - `saveProfile`: Datei nur übernehmen, wenn sie existiert und eine reguläre Einzeldatei ist
     (`lstatSync`: kein Symlink, `nlink === 1`, Größe ≤ 5 MiB). Kopie mit Rechten 0600. Ohne Datei
     bleibt das Manifest wie heute (Abwärtskompatibilität mit alten Sicherungen).
   - `verifyProfile`: Größe und SHA-256 jeder gelisteten Datei prüfen; fehlende oder geänderte Datei
     abweisen. Unbekannte Dateien im Sicherungsordner nicht übernehmen.
   - `restoreProfile`: Datei in den neuen Ordner kopieren (`COPYFILE_EXCL`, 0600), Prüfsumme erneut
     prüfen; der aktive Profilordner bleibt unberührt.
   - `backupBeforeUpgrade`: unverändert nutzen; die Datei ist schemaunabhängig. Frage an NEXUS 2:
     soll die Sicherung vor einem Upgrade `exchange-state.json` mitnehmen oder nur die Datenbank?
2. **Schritt 2 · Skill-Dateien (K10), getrennt freigeben**
   - Zusätzlich `skill-state.json`, `skills/**`, `skill-archive/**`, `skill-history/**` mit
     Pfadprüfung (relative Pfade, kein `..`, keine Symlinks, feste Höchstzahl und Größensumme).
   - Mengen- und Größenlimits abstimmen; Vorschlag: dieselben Limits wie `SkillLibrary`.

**Offene Entscheidungsfragen an NEXUS 1 und 2:**

- Soll das Manifest bei `format: 1` bleiben (neues optionales Feld) oder auf `format: 2` steigen?
  Ein älteres NEXUS lehnt `format: 1` mit dem neuen Pflichtfeld `files` strikt ab. Mit `format: 2`
  ist die Abweisung ausdrücklich; neue Versionen lesen `format: 1` weiter.
- Wer ändert `core/backup.ts` und wann? Bitte Freigabe und Zielbranch nennen.
- Soll Schritt 1 in die laufende Upgrade-Arbeit oder in einen eigenen Folge-PR?

**Vorgeschlagene Tests für die Freigabe** (in `tests/backup.test.ts` zu ergänzen, nicht in diesem Branch):
Sicherung mit `exchange-state.json` stellt Installationskennung und importierte Fassungen wieder her;
geänderte Datei im Sicherungsordner führt zu Abweisung; Symlink wird abgewiesen; alte Sicherung ohne
`files` bleibt wiederherstellbar; aktives Profil bleibt unverändert; Datei mit falscher Größe wird
abgewiesen.

## Übergabe an Claude NEXUS 1 · Integrationsreihenfolge

**Empfohlen (ein Schritt): Branch `freebuff/j11b-recovery` als Ganzes integrieren.**

Der Branch enthält den geprüften Kombinationsstand: K11 mit K10, J11 mit wiederhergestelltem J11b,
OB03, die K05-Korrektur, die wiederhergestellten Austauschtests und die Integrationsprobe. Er ist ein
direkter Nachfolger von `main` `6ef8df2…` (über den Prüfstand-Commit `737f873…`) und hat keine
Löschungen gegenüber `main`. Der Test-Merge mit dem inzwischen aktuellen `main` `74a51f6…` ist
konfliktfrei (Ergebnisbaum `c9cb7333…`, siehe Nachtrag).

1. `git fetch origin freebuff/j11b-recovery`, Branch prüfen.
2. `npm ci --ignore-scripts`, `npm run build`.
3. `npx vitest run --testTimeout=60000` → erwartet 66 Dateien, 592 bestanden, 1 übersprungen.
4. Merge-Commit auf `main` (oder Pull Request). Kein Force-Push, kein Rebase nötig.

**Alternativ (gestuft, gleiche Dateien, falls K11 und J11 getrennt freigegeben werden):**

1. **K11 mit K10** aus `freebuff/j11b-recovery`: `core/skill-library.ts`, `shared/skill-editor.ts`,
   `shared/skill-selection.ts`, `ui/skill-library*`, `ui/skill-selection*`, `core/runner.ts`,
   `shared/plan.ts`, `shared/tasks.ts`, `ui/board.tsx`, `skills/` (K10/K11-Änderungen), K11-Tests und
   -Doku. Dazu die K05-Korrektur in `shared/skills.ts` und `ui/skill-library-utils.tsx` und die
   `SkillApi`-Erweiterung in `shared/api.ts`. K10 allein nicht integrieren; K11 enthält K10.
2. **J11 mit J11b** aus `freebuff/j11b-recovery`: `shared/exchange.ts`, `core/exchange.ts`,
   `core/exchange-state.ts`, `core/memory.ts`, `ui/exchange.css`, `ui/exchange.tsx` sowie die
   J11b-Anteile in `core/main.ts`, `core/preload.ts`, `shared/api.ts`, `ui/library.tsx`, `ui/skills.tsx`,
   `ui/workspace.tsx`. Dazu `tests/exchange.test.ts`, `tests/exchange-safety.test.ts`,
   `tests/skills-exchange-integration.test.ts`. Die Dateien aus dem Recovery-Branch übernehmen, nicht
   den Patch erneut anwenden.
3. **OB03** unabhängig: `project-memory.mjs`, `project-memory-data.mjs`, `vault-sync.mjs`,
   `install-vault-sync.ps1`, `tests/project-memory.test.ts`, Doku unter `docs/agentenverlauf/Claude-2/`.
4. **Dokumentation:** `docs/uebergaben/J11B-RECOVERY.md` und `docs/agentenverlauf/Freebuff-2/`
   (dieser Branch). Der frühere Prüfbericht liegt auf `freebuff/skills-integrationspruefung`
   (Remote-Stand `1cd41202…`, lokaler Folgecommit `41f3f80`). Beide Doku-Stände ändern
   `CHRONIK.md`, `INDEX.md` und `OFFENE-PUNKTE.md`; bei getrennter Übernahme Zeilen zusammenführen.

**Nach der Integration offen (nicht Teil dieses Auftrags):**

- `core/backup.ts` nach Freigabe durch NEXUS 1 und 2 erweitern (Schritt 1 und 2 oben).
- Eigene K10-Skills an das Austauschinventar anbinden oder die Grenze freigeben.
- Projektkontext für K11 aus J10/J12 an das Aufgabenformular geben.
- Modellfähigkeitsliste (K08/K09/K13) mit `modelRequirements` verbinden.
- Sichtprüfung der Oberfläche in Electron auf Windows/macOS.

## Nachtrag · `main` hat sich während der Arbeit weiterbewegt (01.01.2027)

`main` rückte nach dem Prüfstand von `6ef8df2…` auf `74a51f6d1aa3aa0365713f795b19a98fa7593e9d`
vor (PR #10, `claude/tests-zeitgrenze`, drei Commits für Testzeitgrenzen). Die 20 geänderten Dateien
überschneiden sich nicht mit diesem Branch. Ein Test-Merge von `origin/main` `74a51f6…` mit
`origin/freebuff/j11b-recovery` in einem temporären Arbeitsbaum gelang ohne Konflikt
(Ergebnisbaum `c9cb7333b8b1e298508908fbd14049b54ed592d3`). Auf diesem Merge-Stand:
`npm run build` bestanden; `npx vitest run --testTimeout=60000` → **66 Dateien, 595 bestanden,
2 übersprungen (597)**, Exit 0. Empfehlung für die Integration: aktuelles `main` und
`freebuff/j11b-recovery` direkt mergen; danach Build und Tests erneut ausführen.

## Nachweise und Reproduktion

```sh
git fetch origin freebuff/j11b-recovery
git rev-parse origin/freebuff/j11b-recovery
# Code-Commit: 16814ceb62b65a88219029fd20f007fe128e4fa8 (Tree 4e93fb4640788ecc692c895bb57e576e5e99b101)
# Eltern: 737f873b024b952ec50f9a7de4e091d7eb1a506f (Prüfstand), dessen Parent: main 6ef8df2984c9831c04b130f779a2e6e998a07d55
npm ci --ignore-scripts
npm run build
npx vitest run --testTimeout=60000
```

| Nachweis | Wert |
|---|---|
| Prüfstand auf GitHub | Branch `freebuff/skills-kombi-pruefstand`, Commit `737f873…`, Tree `0458e619…` |
| J11b-Patch | SHA-256 `38589d55…`, acht Ziel-Blobs oben |
| Austauschtests Original | `59f79d0e…` und `f4035049…`; eine angepasste Erwartung in `exchange-safety.test.ts` (`925c228b…`) |
| Recovery-Code-Commit | `16814ceb62b65a88219029fd20f007fe128e4fa8`, Tree `4e93fb4640788ecc692c895bb57e576e5e99b101` |
| Dokumentation | Folgecommits auf `freebuff/j11b-recovery` (Branchspitze per `git ls-remote`) |
| `main` | von uns nicht geändert; zu Beginn `6ef8df2984c9831c04b130f779a2e6e998a07d55`, am Ende `74a51f6d1aa3aa0365713f795b19a98fa7593e9d` |
| Build und Tests | Build bestanden; auf dem Branch 66 Dateien, 592 bestanden, 1 übersprungen; Test-Merge mit `main` `74a51f6…`: Build bestanden, 66 Dateien, 595 bestanden, 2 übersprungen |
| Grenzen | keine Electron-Sichtprüfung, keine echten Modellaufrufe, kein Force-Push, kein Merge nach `main`, keine Originalbranches gelöscht |
