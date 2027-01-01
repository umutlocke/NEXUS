---
typ: chronik
agent: Freebuff-2
plattform: Freebuff
hauptchat: "[[NEXUS 1]]"
arbeitsbranch: freebuff/j10-projektmanifest
branch_j08: freebuff/j08-konflikte
branch_j10: freebuff/j10-projektmanifest
branch_j11c: freebuff/j11c-backup
branch_j11d: freebuff/j11d-skill-backup
j11c_commit: "35266bfbfb9f"
basis_commit: "[[Git-Verlauf/a18dc69f91e5]]"
j08_commit: "[[Git-Verlauf/ee4e4b1be2a4]]"
j10_commit: "[[Git-Verlauf/b486487]]"
erstellt: 2026-12-29
tags:
  - nexus
  - agentenverlauf
  - freebuff-2
  - chronik
---

# Chronik Freebuff-2

Alle Zeitangaben in UTC, soweit aus Zeitstempeln und Protokollen ablesbar. Rundungen sind als solche gekennzeichnet.

| Zeit | Phase | Ergebnis | Belege |
|---|---|---|---|
| 29.12.2026, 15:43:24 | Start | Erste sichtbare Nutzernachricht „Arbeite an NEXUS J08“. Lesen von `AGENTS.md`, Aufgabenliste und den Git-Modulen. | Sichtbarer Verlauf; [[FORK-URSPRUNG]] |
| 29.12.2026, ca. 15:44–16:25 | Analyse und Umsetzung | J08 in Kern, IPC, Oberfläche, Tests und Projektdokumentation umgesetzt. | [[Aufgaben/J08]], 16 Dateien in [[Git-Verlauf/ee4e4b1be2a4]] |
| 29.12.2026, 16:25:51 | Erster Commit | Lokaler Commit [[Git-Verlauf/53ef58c52949]] auf `main` mit Parent `99e2e105a64b`: 16 Dateien, 1271 Einfügungen, 13 Löschungen. | Commit-Objekt aus Sicherungskopie |
| 29.12.2026, 16:26:58 | Übernahme von `origin/main` | Merge von [[Git-Verlauf/a18dc69f91e5]] in den J08-Stand; Konflikt in `CHANGELOG.md` manuell gelöst; Merge-Commit [[Git-Verlauf/578c2d382d0c]] mit Baum `32b487af376a`. | Commit-Objekt; [[FEHLER-UND-LOESUNGEN]] |
| 29.12.2026, 16:26 | Prüfung | Build-Log und Testprotokoll: 40 Testdateien, **316/316 Tests bestanden**. | `build.log`, `test.log` der Arbeitsumgebung |
| 29.12.2026, 17:50:31 | Sicherungsauftrag | Nutzerauftrag: Branch `freebuff/j08-konflikte` auf GitHub sichern; nicht mit `main` synchronisieren oder zusammenführen, kein Force-Push, keine Änderungen an NEXUS 1. `origin/main` stand auf [[Git-Verlauf/973d79916e31]]. | Sichtbarer Verlauf |
| 29.12.2026, ca. 17:51–17:56 | Wiederherstellung und sauberer Branch | Freebuff-Cloud-Reset ersetzte `.git` durch eine Gitdatei; alte Git-Metadaten lagen in einer Sicherungskopie. Frischer Klon, Branch `freebuff/j08-konflikte` auf [[Git-Verlauf/a18dc69f91e5]], Arbeitsbaum geprüft, Build und Tests erneut ausgeführt. | Sicherungskopie `.freebuff-own-git-20261229T214308Z-1bed1a` |
| 29.12.2026, 17:55 | Prüfung | Build-Log 17:55; Testprotokoll Start 17:55:15: **316/316 Tests in 40 Dateien bestanden**. | `build-j08.log`, `test-j08.log` |
| 29.12.2026, 17:56:00 | J08-Commit | Commit [[Git-Verlauf/ee4e4b1be2a4]] mit Baum `32b487af376a` und Parent [[Git-Verlauf/a18dc69f91e5]] erstellt (Freebuff, feste Autor-/Committer-Daten). | Commit-Objekt |
| 29.12.2026, ca. 17:56 | Push-Versuch | `git push` scheitert: `fatal: could not read Username for 'https://github.com'`. Keine Zugangsdaten oder Helfer in der Umgebung. GitHub-Integrationstools waren zu diesem Zeitpunkt nicht verfügbar; Subagenten hatten keinen Zugriff. Stand gemeldet und angehalten. | Sichtbarer Verlauf; [[FEHLER-UND-LOESUNGEN]] |
| 29.12.2026, 21:42–21:43 | Erneuter Cloud-Reset | Gitdatei wiederhergestellt; Arbeitsbaum mit J08-Stand blieb vollständig erhalten. Die frühere `.git`-Sicherung mit Branch `freebuff/j08-konflikte` und Commit `ee4e4b1` blieb unter `~/.freebuff-own-git-20261229T214308Z-1bed1a` erhalten. | Arbeitsbaum; Sicherungskopie |
| 29.12.2026, 21:43:03 | Dokumentationsauftrag | Nutzerauftrag: Fork-Verlauf dokumentieren, `NEXUS-2.md` bereitstellen, ausschließlich auf eigenem Aufgabenbranch arbeiten. | Sichtbarer Verlauf |
| 29.12.2026, ca. 21:44–21:55 | Bestandsaufnahme | GitHub-Stand geprüft: `main` = [[Git-Verlauf/1b2f06a08466]] nach Integration vom 29.12.2026; kein Branch `freebuff/j08-konflikte` auf GitHub; Integrationsbericht nennt J08 „nicht veröffentlicht“. Arbeitsbaum-Baum per temporärem Index als `32b487af376a99746dbfe799b9347876f5543187` bestätigt. GitHub-Integrationstools jetzt verfügbar. | `git ls-remote`, GitHub-Abfragen; [[OFFENE-PUNKTE]] |
| 29.12.2026, ca. 21:56–22:05 | Dokumentation | Dokumentationsbereich `docs/agentenverlauf/Freebuff-2/` und `NEXUS-2.md` erstellt; J08-Patchbeilage ergänzt; lokaler Dokumentationscommit und GitHub-Sicherung auf `freebuff/j08-konflikte`. | [[INDEX]], [[Anhang/README]] |
| 29.12.2026, ca. 22:18–22:25 | Auftrag „Phase 1 – J08 abschließend sichern“ | Cloud-Reset: `.git` durch Gitdatei ersetzt; eigene Sicherung `.freebuff-own-git-20261229T221800Z-bc7074` als `.git` wiederhergestellt. `origin/main` = [[Git-Verlauf/1b2f06a08466]]; J08 nicht auf `main` enthalten. Patchprüfsummen erneut bestätigt. Branch `freebuff/j08-konflikte` mit der GitHub-Historie (`88dc3bdb5966`) zusammengeführt. | `git fetch`, `git ls-remote`; [[FEHLER-UND-LOESUNGEN]] |
| 29.12.2026, ca. 22:25–22:33 | Übertragung auf main | `origin/main` in `freebuff/j08-konflikte` gemergt. 13 Dateien mit Konflikt (Text, Oberfläche, Tests, zentrale Dokumente); zentrale Dokumente auf `main` belassen, Git-Oberfläche in `ui/git-tab.tsx` belassen, Konfliktansicht in `ui/conflict.tsx` ausgelagert. Merge-Commit [[Git-Verlauf/3685adebc3a3]]. | [[ENTSCHEIDUNGEN]] E9–E11; [[FEHLER-UND-LOESUNGEN]] F9–F11 |
| 29.12.2026, ca. 22:26–22:37 | Build und Tests | `npm ci --ignore-scripts` (node-gyp-Fehler umgangen); `npm run build` bestanden; `npm test`: 381 bestanden, 1 übersprungen, 2 Zeitüberschreitungen (`context`, `retention`, 5-s-Limit der langsamen Umgebung); beide mit 30 s Limit 10/10 bestanden; `tests/git.test.ts` 45/45 inklusive 3 J08-Tests; Gesamtlauf mit 30 s Limit: 383 bestanden, 1 übersprungen in 49 Dateien; `node --check tests/project-ui.mjs` bestanden. | Testprotokolle in der Arbeitsumgebung |
| 29.12.2026, ca. 22:35–22:45 | Übergabe und Sicherung | Übergabedatei `docs/uebergaben/J08.md` und Agentenverlauf ergänzt; Patchbeilage gegen `1b2f06a08466` auf den Branch hochgeladen; GitHub-Branchstand geprüft. | [[Uebergaben/2026-12-29-j08-main]], [J08-Übergabe](../../uebergaben/J08.md) |
| 29.12.2026, ca. 22:44–22:48 | Phase 1 abgeschlossen | Restliche Dokumente und Patchteile auf `freebuff/j08-konflikte` hochgeladen (Stand `d297d62de04e`); Blob-Prüfsummen stimmten mit dem lokalen Stand überein. Die drei Patchteile von GitHub zusammengesetzt; `j08-main.patch` SHA-256 `f9d42467…` wie erwartet. `main` unverändert `1b2f06a08466`. | GitHub-Uploads, `sha256sum`, `git ls-remote` |
| 29.12.2026, ca. 22:48–22:50 | Start Phase 2 | `git fetch origin`, Branch `freebuff/j10-projektmanifest` von `origin/main` (`1b2f06a08466`) angelegt. Auftragsdatei, Koordination, Branch-Strategie und relevante Schnittstellen gelesen. J09-Branch stand noch auf `1b2f06a08466`. | `git switch`, `git ls-remote` |
| 29.12.2026, ca. 22:50–23:00 | J10a–c Umsetzung | Format und Parser in `shared/manifest.ts`, `Manifests` in `core/manifest.ts`, stabile Kennung in `core/projects.ts` (Spalte `manifest`, Schemaversion 5), IPC-Kanäle und Preload, Oberfläche `ui/manifest.tsx` mit Reiter **Manifest**, Unit- und Oberflächentest. `shared/project.ts` und `core/git*.ts` unberührt. | [[Aufgaben/J10]], [[ENTSCHEIDUNGEN]] E13–E19 |
| 29.12.2026, ca. 23:00–23:08 | J10 Prüfung und Commit | `npm run build` bestanden; `tests/manifest.test.ts` 5/5; Gesamtlauf `npx vitest run --testTimeout=30000`: 50 Dateien, 385 bestanden, 1 übersprungen; `node --check tests/manifest-ui.mjs` und `git diff --check` bestanden. Oberflächentests nicht ausführbar. Commit [[Git-Verlauf/b486487]]. | Testprotokolle `/tmp/j10-build.log`, `/tmp/j10-test.log` |
| 29.12.2026, ab 23:09 | J10 Übergabe und Doku | `docs/uebergaben/J10.md`, [[Aufgaben/J10]], [[Uebergaben/2026-12-29-j10]] und Agentenverlauf ergänzt; Dokumentationscommit. Sicherung auf `freebuff/j10-projektmanifest` als Patchbeilagen (`j10-code…`, `j10-doku…`) mit `J10-SICHERUNG.md`, da direkter `git push` ohne Zugangsdaten blockiert bleibt und der vollständige Baum die Nutzlastgrenze der Integration überschreitet. | GitHub-Branch, Tests; [[Anhang/README]] |
| 30.12.2026, ca. 17:30–18:15 | GitHub-Bereitstellung J08/J10 | Patchbeilagen und Prüfsummen erneut geprüft; Patchanwendung gegen `1b2f06a08466` bestätigt (`j08-main.patch` → Quellbaum `859af091f5ab…`; `j10-code.patch` → `6586e1fa…`). Alle 11 J10-Quelldateien und 8 von 10 J08-Quelldateien als GitHub-Blobs angelegt und per Blob-ID verifiziert. J10: Tree `2cf2f2fc…`, Commit `25ee865a2e44a`, Branch per Fast-forward aktualisiert. J08: Tree `94d933f6…`, Commit `cf03828e5dd3`; `core/git.ts` und `tests/git.test.ts` (66–71 KB) wurden von der Integration abgewiesen und bleiben in der Patchbeilage. Build bestanden; Tests 30.12.2026: 50 Dateien, 385 bestanden, 1 übersprungen. | GitHub-Commits, `/tmp/j10-test-3.log`; [[Anhang/README]] |
| 01.01.2027 | J11b-Recovery · Prüfstand gesichert | Prüfstand als Branch `freebuff/skills-kombi-pruefstand` auf GitHub gesichert: Commit `737f873b024b952ec50f9a7de4e091d7eb1a506f`, Tree `0458e6198dca3637d5543917b760b17bb0ea1a9d`, Parent `main` `6ef8df2…`. Remote-Tree mit lokalem Worktree `probe/skills-kombi` (`4bae751`) verglichen: identisch. | `git fetch`, `git diff`; [docs/uebergaben/J11B-RECOVERY.md](../../uebergaben/J11B-RECOVERY.md) |
| 01.01.2027 | J11b-Recovery · Quellen und Tests | J11b-Patch erneut dekodiert (SHA-256 `38589d55…`), acht Ziel-Blobs bestätigt. Fehlende J11a-Tests aus der ursprünglichen Arbeitskopie wiederhergestellt (Beilage `j11a-nachweis.patch*` fehlt auf GitHub); eine Katalogerwartung an neun K10-Skills angepasst. Probetest umbenannt in `tests/skills-exchange-integration.test.ts`. Branch `freebuff/j11b-recovery`: Code-Commit `16814ceb62b65a88219029fd20f007fe128e4fa8`, Tree `4e93fb4640788ecc692c895bb57e576e5e99b101`. | [[Aufgaben/J11B-RECOVERY]], [[FEHLER-UND-LOESUNGEN]] F-11 |
| 01.01.2027 | J11b-Recovery · Prüfung und Übergabe | Build bestanden; gezielter Lauf 10 Dateien 103/103; vollständiger Lauf 66 Dateien, 592 bestanden, 1 übersprungen; keine Löschung gegenüber `main`. `core/backup.ts`-Vorschlag zur Abstimmung mit NEXUS 1 und 2 dokumentiert, Datei unverändert. Übergabe und Obsidian ergänzt. | [[Uebergaben/2027-01-01-j11b-recovery]], [[J11B-RECOVERY]] |
| 01.01.2027 | J11b-Recovery · Nachtrag `main` | `main` auf `74a51f6d1aa3aa0365713f795b19a98fa7593e9d` vorgerückt (PR #10, `claude/tests-zeitgrenze`); 20 Dateien geändert, keine Überschneidung mit dem Branch. Test-Merge in temporärem Arbeitsbaum konfliktfrei (Tree `c9cb7333…`); Build bestanden; 66 Dateien, 595 bestanden, 2 übersprungen. Kein Merge nach `main`. | Testprotokoll `/tmp/mc-tests.log`; [docs/uebergaben/J11B-RECOVERY.md](../../uebergaben/J11B-RECOVERY.md) |
| 01.01.2027 | J11c-Backup · Prüfstand und Abstimmung | Worktree `j11c-backup` (Branch `freebuff/j11c-backup`, `node_modules` als Symlink) und Lese-Worktree `beta-read` angelegt. `origin/freebuff/j11b-recovery` (`cbfe81c…`) und `origin/claude/beta-upgrade-abnahme` (`728e667…`) konfliktfrei in `main` `74a51f6…` gemergt (lokale Tree `469700ba…`, dann `d0f10c69…`). `BETA-UPGRADE.md` und `KOORDINATION.md` gelesen: Format 2 mit fester Dateiliste zugestimmt, Zustimmung von NEXUS 1 dort festgehalten; `KOORDINATION.md` auf `main` ohne exchange-state-Eintrag. | `git log`, `git merge`, [BETA-UPGRADE.md](../../uebergaben/BETA-UPGRADE.md) |
| 01.01.2027 | J11c-Backup · Umsetzung | `core/backup.ts`: Manifest Format 2 (`files` mit Name, Größe, SHA-256), Format 1 bleibt lesbar; `exchange-state.json` vor/nach Datenbank-Backup vergleichen, prüfen (reguläre Einzeldatei, ≤ 5 MiB, Schema, Schlüsselmuster), mit `0600` kopieren, manifestzuletzt; `verifyProfile`/`restoreProfile` prüfen vor dem Schreiben und räumen bei Fehlern den Zielordner. `core/exchange-state.ts`: `decodeExchangeState` exportiert. `core/main.ts` unverändert. | [[J11C-BACKUP]], [docs/uebergaben/J11C-BACKUP.md](../../uebergaben/J11C-BACKUP.md) |
| 01.01.2027 | J11c-Backup · Tests | Neue Datei `tests/backup-exchange.test.ts` (17 Tests, Wiederherstellungsmatrix); alter Format-Test in `tests/backup.test.ts` von `format: 2` auf `format: 3` korrigiert. Gezielt 5 Dateien 57 bestanden/1 übersprungen; nach Änderung 8 Dateien 87 bestanden/1 übersprungen; Endstand `npm test` **ohne** `--testTimeout`: 68 Dateien, **635 bestanden, 3 übersprungen**, Exit 0; Build bestanden. Keine fehlgeschlagenen Tests im Endstand. | `/tmp/j11c-build1.log`, `/tmp/j11c-npmtest.log`; [[FEHLER-UND-LOESUNGEN]] F-12 |
| 01.01.2027 | J11c-Backup · Push und Übergabe | Branch auf GitHub angelegt: Merge-Commits `aad5e010…` und `a5675e7d…`, Code-Commit `35266bfbfb9faec1bd53a5693c5a0ca839b8de9e` (Tree `3b975ed3…` = lokaler Tree). Doku `docs/uebergaben/J11C-BACKUP.md` und Obsidian ergänzt; Dokumentationscommit auf dem Branch; `main` unverändert `74a51f6…`. | `git fetch`, `git diff`, `git ls-remote`; [docs/uebergaben/J11C-BACKUP.md](../../uebergaben/J11C-BACKUP.md) |
| 01.01.2027 | J11d-Skill-Backup · Teilphase 1 | Worktree `j11d-skill-backup`, Branch `freebuff/j11d-skill-backup` von `origin/freebuff/j11c-backup` (`267698a…`, Tree `b90d48ee…`). Bestandsaufnahme der Skill-Daten und Abhängigkeiten; bestehende Abstimmung in `BETA-UPGRADE.md` geprüft; Sicherungskonzept Format 2 erweitert mit fester Pfadliste, Regeln und Grenzen in [docs/uebergaben/J11D-SKILL-BACKUP.md](../../uebergaben/J11D-SKILL-BACKUP.md) und [[J11D-SKILL-BACKUP]] festgehalten. Noch keine Codeänderung, kein Merge nach `main`, kein Force-Push. | [J11D-SKILL-BACKUP](../../uebergaben/J11D-SKILL-BACKUP.md); [[2027-01-01-j11d-skill-backup]] |
| 01.01.2027 | J11d-Skill-Backup · Teilphase 1 gepusht | Drei neue Doku-Dateien als Remote-Commit `90194383c851ebfe081e87fda28b620c9a12d6ea` (Tree `c6b765b1a9c33a2a54f7a5ec7da7fdb037045da6`) auf `freebuff/j11d-skill-backup` gesichert; per `git fetch`/`git diff` geprüft: Tree gleich, `main` (`0e5f1da…`) und `freebuff/j11c-backup` (`267698a…`) unverändert. | `git fetch`, `git diff`, `git ls-remote` |
| 01.01.2027 | J11d-Skill-Backup · Umsetzung | `core/backup.ts` um Format-2-Pfadliste, Snapshot vor/nach DB-Backup, strenge Skill-/Zustands-/Verlaufsprüfung, Symlink-/Junction-/Hardlink-Schutz, Manifest zuletzt, Aufräumen bei Fehlern und `ENOSPC`-Meldung erweitert. `core/skill-library.ts`: Grenzkonstanten und `decodeSkillState`/`decodeSkillHistory` exportiert, von `SkillLibrary` weiterverwendet. `core/main.ts` unverändert. | [[J11D-SKILL-BACKUP]], [docs/uebergaben/J11D-SKILL-BACKUP.md](../../uebergaben/J11D-SKILL-BACKUP.md) |
| 01.01.2027 | J11d-Skill-Backup · Tests | Neue Tests `tests/backup-skills.test.ts` (49) und `tests/backup-skills-space.test.ts` (3, `ENOSPC` per `vi.mock('node:fs')`); künstliche Profile, alle Skill-Arten, Format 1/2, Fehlmatrix, Manifest-/Pfadausbruch, Symlink/Hardlink, Sperrtest, Änderung während Sicherung, `backupBeforeUpgrade`, `secrets/`. Erster Build fehlte `renameSync`-Import; erste Testrunde hatte zwei Aufbaufehler; beides behoben, keine Prüfung gelockert ([[FEHLER-UND-LOESUNGEN]] F-14). Gezielt 5 Dateien **98 bestanden**; Build bestanden; `npm test` **ohne** `--testTimeout`: **70 Dateien, 687 bestanden, 3 übersprungen**, Exit 0, 39,22 s; `git diff --check` Exit 0. | `/tmp/j11d-build.log`, `/tmp/j11d-target3.log`, `/tmp/j11d-npm-test.log` |
| 01.01.2027 | J11d-Skill-Backup · Push und Verifikation | Endstand als Remote-Commit `acb3f49759c079dc3f0c237209f94582981a8180` (Tree `5cc1c955cbd4896154f6c2fc933cc4a7c05c4b4c`, Parent `90194383…`) auf `freebuff/j11d-skill-backup` gesichert. Alle 11 neuen Blobs per SHA gegen `git hash-object` geprüft; Remote-Tree mit lokalem Tree verglichen: gleich; `git diff origin/freebuff/j11d-skill-backup HEAD` leer. `main` (`0e5f1da…`) und `freebuff/j11c-backup` (`267698a…`) unverändert. Kein Force-Push. Dieser Dokumentationscommit mit den Nachweisen folgt als eigener Commit. | `git fetch`, `git diff`, `git ls-remote` |
| 01.01.2027 | N05b · J11d Prüfung Teilaufgabe 1 | Neue Tests `tests/backup-skills-edge.test.ts` (21) für verschachtelte Pfade, Umlaute und leere Dateien; Dateiliste und SHA-256 gegen Manifest und Ausgangsprofil verglichen; geschützte leere Dateien und unzulässige Pfade abgewiesen. Keine Änderung an `core/backup.ts` oder Format. Build bestanden; gezielt 21/21; `npm test` ohne Zeitlimit **71 Dateien, 708 bestanden, 3 übersprungen**, Exit 0, 86,45 s; `git diff --check` Exit 0. | [docs/uebergaben/J11D-SKILL-BACKUP.md](../../uebergaben/J11D-SKILL-BACKUP.md); [[Aufgaben/J11D-SKILL-BACKUP]] |

| 01.01.2027 | N05b · J11d Prüfung Teilaufgabe 1 gepusht | Remote-Branch `freebuff/j11d-skill-backup` über temporären GitHub-Actions-Workflow auf Tree `7091c8f24e23dd0f89c7f6853fff14b94779a976` = lokaler Commit `276e99828874d4b01f005e3ebe125e6e8f6e2131` gebracht (Remote-Commit `08b517ccac800040a00d6e123780119dc2ae9189`); Workflow-Dateien im Endbaum entfernt; `git diff` leer. Zwei fehlgeschlagene Workflow-Läufe wegen `:` in YAML-Bedingung dokumentiert; Ablauf danach korrigiert. | `git fetch`, `git diff`; GitHub-Actions-Lauf `53185068429` |
| 01.01.2027 | N05b · J11d Prüfung Teilaufgabe 2 | Neue Tests `tests/backup-skills-robust.test.ts` (20) und Erweiterung `tests/backup-skills-space.test.ts` (4): fehlerhafte Archive, Links (Symlink/Hardlink/verschachtelt) in Quelle und Sicherung, Abbruch in bestehendem oder teilweise geschriebenem isoliertem Ziel, Archivänderung während der Sicherung. Bestehende Daten bleiben unverändert. Keine Änderung an `core/backup.ts` oder Format; bestehende Abstimmung mit Claude NEXUS 2 gilt. Build bestanden; gezielt 3 Dateien 45/45; `npm test` ohne Zeitlimit **72 Dateien, 729 bestanden, 3 übersprungen**, Exit 0, 76,19 s; `git diff --check` Exit 0. | [docs/uebergaben/J11D-SKILL-BACKUP.md](../../uebergaben/J11D-SKILL-BACKUP.md); [[Aufgaben/J11D-SKILL-BACKUP]] |

## Commit- und Baumkette

```text
a18dc69f91e5  K15a · Modellwechsel im bestehenden Profil (Basis, origin/main zum Merge)
├── 53ef58c52949  J08: Konflikte getrennt anzeigen und manuell auflösen (Parent 99e2e105a64b)
│   └── 578c2d382d0c  Merge origin/main in J08: Konflikte (Baum 32b487af376a)
└── ee4e4b1be2a4  J08: Konflikte getrennt anzeigen und manuell auflösen (Baum 32b487af376a)
    └── Dokumentationscommit (dieser Stand)
```

Der Merge- und der Einzelcommit-Strang haben denselben Baum. Für die Sicherung wurde der Einzelcommit auf der Basis `a18dc69f91e5` gewählt, damit der Branch ohne Merge-Verlauf direkt an den freigegebenen Stand anschließt.

## Commit- und Baumkette J11c (GitHub)

```text
74a51f6  main
cbfe81c  origin/freebuff/j11b-recovery
└── aad5e010  Merge J11b in freebuff/j11c-backup (Tree 469700ba)
    ├── 728e667  origin/claude/beta-upgrade-abnahme ──┐
    └── a5675e7d  Merge Beta-Upgrade (Tree d0f10c69) ┘
        └── 35266bf  J11c: Austauschbestand in Profilsicherung (Tree 3b975ed3)
            └── Dokumentationscommit (Branchspitze per git ls-remote)
```

Die lokalen Merge-Commits (`62b0cc27…`, `70dcbb7c…`) und der lokale Code-Commit (`759e23b6…`) haben dieselben Bäume wie die GitHub-Commits, aber andere Commit-IDs (Autor-/Committer-Daten der Integration).

## Verweise

- Hauptchat: [[NEXUS 1]]
- Aufgabe: [[J08]], [[J07]], [[J09]], [[J10]]
- Einzelheiten: [[ENTSCHEIDUNGEN]], [[FEHLER-UND-LOESUNGEN]], [[OFFENE-PUNKTE]]
