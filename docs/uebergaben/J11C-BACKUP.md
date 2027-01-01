# J11C-BACKUP · Austauschdaten in der Profilsicherung

Branch: `freebuff/j11c-backup` · Basis: `main` `74a51f6…` + `freebuff/j11b-recovery` `cbfe81c…` + `claude/beta-upgrade-abnahme` `728e667…`
Vorschlag für den Status: fertig für J11c Schritt 1 (`exchange-state.json`); Skill-Dateien offen; bereit zur Integration für Claude NEXUS 1
Übergabe an: Claude NEXUS 1 · Antwort an: Claude NEXUS 2 (Frage Kennung) · Kein Merge nach `main`

## Ergebnis in Kürze

1. Die Sicherungslogik von Claude NEXUS 2 (U2/U3-Korrekturen in `core/profile.ts`, `core/sqlite.ts`, `core/backup.ts`) ist unverändert im Branch enthalten. Die beiden Merges von `freebuff/j11b-recovery` und `claude/beta-upgrade-abnahme` liefen ohne Konflikt.
2. `exchange-state.json` wird jetzt mitgesichert, geprüft und wiederhergestellt. Das Manifest hat Format 2 mit fester Dateiliste (`name`, `bytes`, `sha256`); Format 1 bleibt lesbar. Die Änderung folgt der Abstimmung in [BETA-UPGRADE.md](BETA-UPGRADE.md#abstimmung-mit-j11--exchange-statejson).
3. Vollständigkeit, Größe (≤ 5 MiB), Format (Schema aus `core/exchange-state.ts`), Integrität (Größe und SHA-256) und Zugangsschlüssel werden bei Sicherung, Prüfung und Wiederherstellung kontrolliert. Fehlende Dateien sind erlaubt; beschädigte, veraltete, gesperrte, verknüpfte oder zu große Dateien werden abgewiesen.
4. Datenbank und Austauschdatei werden als gemeinsamer Stand gesichert: Die Sicherung bricht ab, wenn sich `exchange-state.json` während des Datenbank-Backups ändert. Die Wiederherstellung prüft alles vor dem Schreiben und entfernt bei einem Fehler den neuen Zielordner. Kein halber Zustand bleibt zurück; das aktive Profil bleibt unberührt.
5. Herkunft, importierte Wissenseinträge und importierte Skill-Versionen bleiben erhalten (Installationskennung, `origins`, Skill-Fassungen mit `revision`, `origin`, `importedAt`, `data`). API-Schlüssel und andere Zugangsdaten gelangen nicht in Sicherungen oder in die Austauschdatei.
6. Neue Regressionstests: `tests/backup-exchange.test.ts` mit 17 Tests und Wiederherstellungsmatrix. Vollständiger Standardlauf `npm test` **ohne** `--testTimeout`: 68 Dateien, **635 bestanden, 3 übersprungen (638)**, Exit 0. Keine fehlgeschlagenen Tests.
7. Teilphasen sind auf `freebuff/j11c-backup` gepusht und der Remote-Tree ist mit dem lokalen Baum geprüft: Code-Commit `35266bf…`, Tree `3b975ed3…`; Doku im Folgecommit (Branchspitze per `git ls-remote`).

## Branch und Commits

| Gegenstand | SHA / Baum |
|---|---|
| `main` (unverändert) | `74a51f6d1aa3aa0365713f795b19a98fa7593e9d` |
| `freebuff/j11b-recovery` | `cbfe81cf6f40fcf1b301b620e03dac3296f17ba8` (Tree `553b5a21…`) |
| `claude/beta-upgrade-abnahme` | `728e6672d4fa59336aaed39fde8de9296b6c15d6` (Tree `40183786…`) |
| Merge J11b (lokal / GitHub) | `62b0cc27…` / `aad5e0103019de8a6bf057f1ecb47c3b8381c315` · Tree `469700ba1f2dd6ea35db752c1aee29aab38fdfda` (Eltern `74a51f6…`, `cbfe81c…`) |
| Merge Beta-Upgrade (lokal / GitHub) | `70dcbb7c…` / `a5675e7d4ad41179322188abfd0b992d785ff3ff` · Tree `d0f10c69e00bda7a682dea5543ee1c41f71487f9` (Eltern `aad5e010…`, `728e667…`) |
| J11c-Code (lokal / GitHub) | `759e23b6129e68e1599a22e4b785f7962b33cd1f` / `35266bfbfb9faec1bd53a5693c5a0ca839b8de9e` · Tree `3b975ed3d2a7f64f07ecdcfe2bdb4e1baa6c1456` |
| Arbeitsbaum | Worktree `j11c-backup`, Branch `freebuff/j11c-backup`, `node_modules` als Symlink auf den Nachbar-Worktree (nicht versioniert) |
| Dokumentation | dieser Commit auf `freebuff/j11c-backup`; Obsidian unter `docs/agentenverlauf/Freebuff-2/` |

Die lokalen Merge-Commits und die GitHub-Commits haben dieselben Bäume, aber verschiedene Commit-IDs, weil die GitHub-Integration eigene Autor-/Committer-Daten setzt. Der Remote-Tree wurde per `git fetch` und `git rev-parse` verglichen: remote `3b975ed3…` = lokal `3b975ed3…`, `git diff` leer.

Neue Blobs im Branch: `core/backup.ts` `202d126a…`, `core/exchange-state.ts` `8a5865e5…`, `tests/backup.test.ts` `f54f8f14…`, `tests/backup-exchange.test.ts` `6a6d09a5…`. Für den Beta-Merge wurde der kombinierte `core/main.ts` (Blob `eec504e5…`) hochgeladen; in J11c selbst ist `core/main.ts` unverändert.

## Abstimmung und Koordination

- [BETA-UPGRADE.md](BETA-UPGRADE.md) Abschnitt „Abstimmung mit J11 · `exchange-state.json`“ ist umgesetzt: Manifest Format 2 mit fester Dateiliste; Format 1 bleibt lesbar; erlaubter Name nur `exchange-state.json` (nie Pfad aus dem Manifest); fehlende Datei erlaubt; `saveProfile` und damit `backupBeforeUpgrade` sichern mit; Wiederherstellung prüft vor dem Schreiben mit dem Schema aus `core/exchange-state.ts`.
- `KOORDINATION.md` auf dem Basisstand (`main` `74a51f6…`) enthält noch keinen Eintrag zu `exchange-state.json`; dort steht bei Etappe 6 noch „J11b liegt nur als Patch vor“. Die Zustimmung von Claude NEXUS 1 steht in `BETA-UPGRADE.md`. `KOORDINATION.md` ist eine gemeinsame Datei und wurde von uns **nicht** geändert; Claude NEXUS 1 wird um Nachtrag gebeten.
- Frage von Claude NEXUS 2 (Kennung beim Einspielen auf einem zweiten Rechner): **Unsere Entscheidung: Die Installationskennung bleibt beim Wiederherstellen erhalten.** Begründung: Eine Sicherung ist eine Kopie desselben Profils. Herkunft eingetauschter Einträge und Duplikaterkennung gegenüber anderen Installationen hängen an dieser Kennung. Eine neue Kennung entsteht nur für ein neues, leeres Profil (z. B. Import in ein neues Profil oder alte Sicherung ohne Austauschdatei). Wenn zwei Kopien desselben Profils getrennt weiterlaufen sollen, ist der Austauschweg (Export/Import) der vorgesehene Weg. Bitte um kurze Bestätigung durch NEXUS 1/2; die Entscheidung ist im Code nicht als Sonderfall eingebaut, sondern ergibt sich aus dem Kopieren der Datei.

## Umsetzung

### Manifest und Dateiliste (`core/backup.ts`)

- `manifest` ist eine Unterscheidung nach `format`: Format 1 wie bisher (nur Datenbank) und Format 2 mit `files`. Format 2 erlaubt höchstens einen Eintrag; `name` ist ein Literal `exchange-state.json`, `bytes` positiv und höchstens 5 MiB, `sha256` 64 Hexzeichen; doppelte Namen sind ausgeschlossen.
- Beim Lesen wird der Dateiname nie aus dem Manifest als Pfad verwendet; gelesen wird immer `join(dir, 'exchange-state.json')`.
- Format 1 bleibt vollständig lesbar. Eine in einem Format-1-Ordner liegende `exchange-state.json` wird **nicht** übernommen (alte Sicherungen kannten die Datei nicht).

### Sichern (`saveProfile`, `backupBeforeUpgrade`)

1. Vor dem Datenbank-Backup wird `exchange-state.json` neben der Datenbank gelesen und geprüft: nur reguläre Einzeldatei (`isFile`, kein Symlink, `nlink === 1`), Größe > 0 und ≤ 5 MiB, gültiges UTF-8/JSON, Schema `exchangeState`, kein Muster eines Zugangsschlüssels (`safeExport`). Fehlt die Datei, bleibt die Liste leer.
2. Nach dem Datenbank-Backup wird die Datei erneut gelesen und mit dem ersten Stand verglichen (Existenz und SHA-256). Hat sie sich geändert, bricht die Sicherung mit „Austauschbestand hat sich während der Sicherung geändert. Sicherung erneut starten.“ ab.
3. Die geprüften Bytes werden mit Rechten `0600` (`flag: 'wx'`, `flush`) in den neuen Ordner geschrieben und per SHA-256 nachgeprüft. Das Manifest wird zuletzt geschrieben und enthält Größe und SHA-256.
4. Bei jedem Fehler entfernt `inNewFolder` den neu angelegten Ordner. Ein vorhandener Zielordner wird nie überschrieben (`EEXIST`).
5. `backupBeforeUpgrade` nutzt unverändert `saveProfile`; die automatische Sicherung `vor-schema-N` enthält die Austauschdatei damit automatisch.

### Prüfen und Wiederherstellen (`verifyProfile`, `restoreProfile`)

- `verifyProfile` prüft Manifest, Datenbank (Größe, SHA-256, Integrität, Schema, Auslöser/Sichten) wie bisher. Bei Format 2 prüft es zusätzlich jeden gelisteten Eintrag: Datei vorhanden, reguläre Einzeldatei (kein Symlink, `nlink === 1`), Größe und SHA-256 wie im Manifest, gültiges Schema, keine Schlüsselmuster. Existiert eine `exchange-state.json` im Format-2-Ordner, die nicht im Manifest steht, wird die Sicherung abgewiesen („Sicherung enthält eine nicht aufgeführte Datei.“). Bei Format 1 wird eine solche Datei ignoriert.
- Die Prüfung mit dem Schema aus `core/exchange-state.ts` läuft **vor** dem Schreiben. Dafür ist `decodeExchangeState(data)` in `core/exchange-state.ts` exportiert; `ExchangeStore.load` nutzt dieselbe Funktion, damit Austausch und Sicherung dasselbe Format prüfen.
- `restoreProfile` übernimmt die geprüften Bytes aus `checkBackup`, kopiert zuerst die Datenbank (`COPYFILE_EXCL`, `0600`, Prüfsumme, Öffnen mit `History`), danach die Austauschdatei (`0600`, `wx`, Prüfsumme). Jeder Fehler entfernt den neuen Ordner. Das aktive Profil ist nie Ziel.

### Konsistenz zwischen Datenbank und Austauschdatei

- `Exchange.importApply` schreibt Datenbank und `exchange-state.json` in einem synchronen Abschnitt. Deshalb kann keine Sicherung einen Import „in der Mitte“ sehen.
- `saveProfile` vergleicht die Austauschdatei vor und nach dem asynchronen SQLite-Backup. Ändert sie sich währenddessen (Import oder fremdes Programm), wird die Sicherung verworfen. Damit enthält eine erfolgreiche Sicherung immer Datenbank und Austauschdatei aus demselben Stand.
- Die Wiederherstellung schreibt nur in einen neuen Ordner und entfernt ihn bei jedem Fehler. Es gibt keinen halb wiederhergestellten Profilordner.
- **Grenze:** Eine absichtlich veränderte Sicherung, bei der Datenbank **und** Manifest neu berechnet wurden, ist von einer gültigen Sicherung nicht unterscheidbar; das ist die allgemeine Grenze von Prüfsummen ohne Signatur. Eine ältere, gültige Austauschdatei aus einer früheren Sicherung ohne neues Manifest wird über die Prüfsumme abgewiesen; ein unbekanntes/neueres Format wird über das Schema abgewiesen. Herkunftseinträge können auf später gelöschte Notizen zeigen; das Schema lässt das zu und die Sicherung verändert daran nichts.

### Zugangsdaten

- API-Schlüssel liegen im getrennten Ordner `secrets/` (verschlüsselt) und werden von `saveProfile` nicht kopiert. Die Datenbank enthält keine Schlüssel (bestehender Test in `tests/secrets.test.ts`).
- `checkExchange` prüft die Austauschdatei zusätzlich mit `safeExport`. Enthält sie ein Schlüsselmuster (z. B. `sk-…`, `ghp_…`, `AKIA…`, privaten Schlüssel), werden Sicherung und Wiederherstellung mit „Austauschbestand enthält vermutlich einen Zugangsschlüssel…“ abgebrochen.
- Das Manifest enthält keine Pfade, keine Titel und keine Schlüssel.

## Wiederherstellungsmatrix

| Fall | Verhalten | Nachweis |
|---|---|---|
| Format 2 mit gültiger `exchange-state.json` | Datenbank und Datei wiederhergestellt; Installationskennung, Herkunft, importierter Wissenseintrag und Skill-Version bleiben erhalten; Rechte `0600`; aktives Profil unverändert | `tests/backup-exchange.test.ts` · „sichert und stellt Austauschdaten mit Herkunft, Wissenseintrag und Skill-Version wieder her“ |
| Profil mit Austauschdaten vor Schemaumstellung | `backupBeforeUpgrade` sichert Datenbank und Datei (Format 2, Schema 0); Wiederherstellung enthält beide | „sichert Austauschdaten auch vor einer Schemaumstellung“ |
| Profil ohne `exchange-state.json` (Format 2) | Sicherung mit `files: []`; Wiederherstellung ohne Datei; `Exchange` legt später eine neue Datei mit neuer Kennung an | „sichert Profile ohne Austauschdatei mit leerer Dateiliste“ |
| Ältere Sicherung Format 1, ohne Datei | Wiederherstellung nur der Datenbank; keine Datei angelegt; `Exchange` erzeugt neue Kennung | „liest ältere Sicherungen im Format 1 weiter und übernimmt dort keinen Austauschbestand“ |
| Format 1, beiseitegelegte Datei im Sicherungsordner | Datei wird nicht übernommen (Format 1 kannte sie nicht) | derselbe Test |
| Datei in Format 2 fehlt | Abweisung „Sicherung unvollständig.“, kein Zielordner, aktives Profil unverändert | „weist Sicherungen mit fehlender oder nicht aufgeführter Austauschdatei ab“ |
| Datei in Format 2 nicht im Manifest gelistet | Abweisung „Sicherung enthält eine nicht aufgeführte Datei.“ | derselbe Test |
| Datei beschädigt (angehängt) | Abweisung über Prüfsumme | Matrixtest „nachträglich veränderte Austauschdatei“ |
| Veraltete Datei aus früherer Sicherung (Manifest unverändert) | Abweisung über Prüfsumme | Matrixtest „veraltete Austauschdatei aus früherer Sicherung“ |
| Beschädigtes JSON mit passendem Manifest | Abweisung „beschädigt oder nicht lesbar“ | Matrixtest „beschädigtes JSON mit passendem Manifest“ |
| Unbekanntes/neueres Format mit passendem Manifest (`version: 2`) | Abweisung „ungültiges Format“ | Matrixtest „unbekanntes oder neueres Format mit passendem Manifest“ |
| Zugangsschlüssel in der Austauschdatei (Manifest passend) | Abweisung „Zugangsschlüssel“ | Matrixtest „Zugangsschlüssel in der Austauschdatei“ |
| Datei über 5 MiB | Abweisung schon am Manifest (Grenze `bytes`) | Matrixtest „Austauschdatei über 5 MiB“ |
| Verknüpfung statt Datei | Abweisung „Sicherung unvollständig.“ | Linux-Test „weist eine Verknüpfung anstelle der Austauschdatei ab“ (auf Windows ausgelassen) |
| Datei gesperrt/nicht lesbar (Rechte `000`) | beim Sichern und Wiederherstellen klare Meldung mit „Kein Zugriff“; kein halber Ordner; nach Freigabe funktioniert beides | Linux-Test „weist eine gesperrte Austauschdatei ab…“ (auf Windows und als root ausgelassen) |
| Änderung während der Sicherung | Abbruch „während der Sicherung geändert“, kein Zielordner, Profil unverändert | „bricht ab, wenn sich die Austauschdatei während der Sicherung ändert“ |
| Schlüssel im Profil (`secrets/`) | Sicherung enthält keinen Schlüssel und keinen `secrets`-Ordner; Wiederherstellung ohne Schlüssel | „hält Schlüssel aus Datenbank, Sicherung, Austauschdatei und Wiederherstellung heraus“ |
| Schlüssel in der Austauschdatei des Profils | Sicherung wird abgelehnt, kein Ordner | „verweigert die Sicherung, wenn die Austauschdatei einen Schlüssel enthält“ |

Alle Matrixfälle prüfen zusätzlich: aktives Profil (Datenbank und Austauschdatei) bleibt bytegleich; bei Fehlern entsteht kein Zielordner.

## Tests

| Lauf | Befehl | Ergebnis |
|---|---|---|
| Build | `npm run build` | bestanden (Exit 0) |
| Gezielt vor der Änderung | `npx vitest run tests/backup.test.ts tests/profile.test.ts tests/exchange.test.ts tests/exchange-safety.test.ts tests/skills-exchange-integration.test.ts` | 5 Dateien, 57 bestanden, 1 übersprungen |
| Gezielt nach der Änderung | dieselben Dateien + `tests/backup-exchange.test.ts`, `tests/secrets.test.ts`, `tests/hostile.test.ts` | 8 Dateien, 87 bestanden, 1 übersprungen (Zwischenstand vor der Korrektur des alten Format-Tests) |
| Gezielt nach Korrektur | `npx vitest run tests/backup.test.ts tests/backup-exchange.test.ts` | 2 Dateien, 32 bestanden |
| **Vollständiger Standardlauf** | `npm test` (= `vitest run`, **ohne** `--testTimeout`) | **68 Dateien, 635 bestanden, 3 übersprungen (638)**, Exit 0 |
| Diffprüfung | `git diff --check` | bestanden (Exit 0) |

**Übersprungene Tests (3, alle plattformabhängig; auf Linux nicht anwendbar):**

1. `tests/profile.test.ts` · „behält die bisherige Sicherung, solange ein Programm sie geöffnet hat“ (nur Windows: Dateisperre).
2. `tests/clone.test.ts` · „bricht den Klon auch ab, wenn Windows den Aufruf von taskkill verweigert“ (nur Windows).
3. `tests/hostile-git.test.ts` · „startet kein git.exe aus dem Projektordner“ (Windows-spezifischer Fall).

**Fehlgeschlagene Tests:** keine im Endstand. Zwischenstand: `tests/backup.test.ts` · „weist ab: unbekanntes Format“ schlug fehl, weil `reseal({ format: 2 })` nach der Einführung von Format 2 ein gültiges Manifest ergab. Der Test prüft jetzt `format: 3`; die Absicht (unbekanntes Format wird abgewiesen) bleibt gleich. Siehe `FEHLER-UND-LOESUNGEN.md` F-12.

**Grenzen der Prüfung:** Linux-Cloud, keine Electron-Sichtprüfung, keine echten Modellaufrufe, keine echten Nutzerprofile. Sperrtests nutzen auf Linux `chmod 000` (EACCES) statt einer Windows-Dateisperre; der Symlink-Test läuft nicht auf Windows. Der neue Code in `core/main.ts` wurde nicht geändert, weil die Konsistenz in der Sicherungsschicht gelöst ist.

## Entscheidungen

| Anlass | Wahl | Begründung / verworfene Alternative |
|---|---|---|
| Manifest | Format 2 mit `files`, Format 1 bleibt lesbar | Abstimmung mit NEXUS 2: ältere NEXUS-Versionen lehnen Format 2 ausdrücklich ab, statt die Datei still wegzulassen. Format 1 mit optionalem Feld hätte alten Versionen ein unbekanntes Feld untergeschoben. |
| Erlaubte Namen | feste Liste mit `exchange-state.json`; Pfad nie aus Manifest | Schutz vor Pfadausbrüchen; Erweiterung um Skill-Dateien später über dieselbe Liste |
| Fehlende Datei | erlaubt | Datei entsteht erst beim ersten Austausch; alte Profile haben sie nicht |
| Beschädigte/gesperrte Datei beim Sichern | Sicherung wird abgelehnt | Eine Sicherung, die Erfolg meldet, aber Daten weglässt, wäre gefährlicher als eine klare Fehlermeldung. Alternativ „Datei auslassen“ verworfen. |
| Konsistenz | Snapshot-Vergleich vor/nach DB-Backup + atomarer neuer Ordner | Kein Eingriff in DB und `Exchange` nötig; `importApply` ist synchron. Alternative: gemeinsame Transaktion über zwei Dateien gibt es nicht. |
| Kennung auf zweitem Rechner | bleibt erhalten | Wiederherstellung ist eine Kopie desselben Profils; Herkunft und Duplikaterkennung bleiben gültig. Neue Kennung nur bei neuem Profil/Import. |
| Schlüsselmuster | `safeExport` auf Austauschdatei | Verhindert, dass eine manipulierte Datei Schlüssel in die Sicherung trägt. Manche Textmuster werden erkannt, nicht jeder mögliche Schlüssel; `secrets/` bleibt getrennt. |
| `core/main.ts` | unverändert | Kein zusätzlicher Guard nötig; Änderung während einer Sicherung führt zum Abbruch der Sicherung, nicht zu inkonsistenten Daten. |

## Fehlgeschlagene Wege

- **Format-2-Test in `tests/backup.test.ts`**: Der bestehende Test für „unbekanntes Format“ setzte `format: 2`; das ist jetzt ein gültiges Format. Behoben durch `format: 3` (Tests nicht gelockert).
- **Guard in `core/main.ts`**: Ein zusätzlicher `copying`-Schutz für `exchange-import-apply` wurde erwogen und wieder verworfen, weil die Sicherungsschicht den Fall bereits sauber abweist und `core/main.ts` ungetestet in Electron bliebe. `core/main.ts` ist daher gegenüber dem Beta-Stand unverändert.
- **Merge-Historie über GitHub-API**: Die GitHub-Integration setzt eigene Commit-Daten; volle lokale Merge-Commits haben andere IDs. Gelöst durch Nachbau der Bäume über `base_tree` und vorhandene Blobs; nur der kombinierte `core/main.ts` und die vier J11c-Dateien wurden hochgeladen. Der Remote-Tree stimmt mit dem lokalen Baum überein.

## Offen

- **Skill-Dateien (K10/K11):** `skill-state.json`, `skills/`, `skill-archive/`, `skill-history/` sind nicht Teil von J11c Schritt 1 und werden weiterhin nicht gesichert. Vorschlag: über dieselbe Dateiliste mit festen Regeln und Größenlimits, getrennt freigeben.
- **Kennung auf zweitem Rechner:** Entscheidung „bleibt erhalten“ steht oben; Bestätigung durch Claude NEXUS 1/2 erbeten.
- **`KOORDINATION.md`:** Eintrag zu `exchange-state.json` und Stand J11b/J11c fehlt auf `main`; gemeinsame Datei nicht geändert.
- **Electron-Sichtprüfung:** Sicherung/Wiederherstellung über die Oberfläche nicht in Electron geprüft; die Funktionen sind über `core/backup.ts` und Tests abgedeckt.
- **Windows-Dateisperre:** Sperrtests für `exchange-state.json` laufen auf Linux über `chmod 000`; ein echter Windows-Sharing-Lock ist hier nicht prüfbar.
- **Veraltete, aber vollständig neu versiegelte Sicherung:** nicht von einer gültigen Sicherung unterscheidbar (Grenze ohne Signatur).

## Übergaben

- **Claude NEXUS 1:** Branch `freebuff/j11c-backup` enthält `main` `74a51f6…`, `freebuff/j11b-recovery` `cbfe81c…`, `claude/beta-upgrade-abnahme` `728e667…` und J11c (Code-Tree `3b975ed3…`). Bitte `KOORDINATION.md` nachtragen, Kennungsentscheidung bestätigen und Schritt 1 (`exchange-state.json`) mit den Basisbranches integrieren. `main` wurde nicht verändert; kein Force-Push; keine Originalbranches gelöscht.
- **Claude NEXUS 2:** Abstimmung aus `BETA-UPGRADE.md` umgesetzt. Antwort auf die Kennungsfrage: bleibt beim Wiederherstellen erhalten (Begründung oben). Bitte bestätigen; falls eine neue Kennung gewünscht ist, wäre das ein eigener Auftrag mit Änderung an `ExchangeStore`/`restoreProfile` und neuen Tests.
- **Nacharbeiten:** Skill-Dateien sichern; Electron-Sichtprüfung; Windows-Sperrtests auf Windows ausführen.

## Nachweise und Reproduktion

```sh
git fetch origin freebuff/j11c-backup
git rev-parse origin/freebuff/j11c-backup
git ls-remote origin refs/heads/freebuff/j11c-backup
# Code-Tree: 3b975ed3d2a7f64f07ecdcfe2bdb4e1baa6c1456
npm ci --ignore-scripts
npm run build
npm test
```

| Nachweis | Wert |
|---|---|
| Remote-Code-Tree | `3b975ed3d2a7f64f07ecdcfe2bdb4e1baa6c1456` = lokaler Tree |
| Remote-Code-Commit | `35266bfbfb9faec1bd53a5693c5a0ca839b8de9e` (Eltern `a5675e7d…`) |
| Remote-Merge-Commits | `aad5e010…` (Tree `469700ba…`), `a5675e7d…` (Tree `d0f10c69…`) |
| Dokumentation | Folgecommit auf `freebuff/j11c-backup`; Branchspitze per `git ls-remote` |
| `main` | unverändert `74a51f6d1aa3aa0365713f795b19a98fa7593e9d` |
| Build und Tests | Build bestanden; `npm test` 68 Dateien, 635 bestanden, 3 übersprungen, Exit 0 |
