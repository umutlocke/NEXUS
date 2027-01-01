# J11D-SKILL-BACKUP · Vollständige Skill-Sicherung und Wiederherstellung

Branch: `freebuff/j11d-skill-backup` · Basis: `freebuff/j11c-backup` (`267698a…`, Tree `b90d48ee…`)
Status: Teilphase 1 · Bestandsaufnahme, Abstimmung und Sicherungskonzept
Übergabe an: Claude NEXUS 1 · Abstimmung mit: Claude NEXUS 1 und Claude NEXUS 2 · Kein Merge nach `main`

## Ergebnis in Kürze (Teilphase 1)

1. Die dauerhaft benötigten Skill-Daten im Profilordner sind erfasst: `skill-state.json`, `skills/`, `skill-archive/` und `skill-history/`. Dazu kommen die bereits in J11c gesicherten Abhängigkeiten: `exchange-state.json` für importierte Skill-Fassungen und Herkunft, `nexus.sqlite` für Projekte, Rechte und Notizen. Mitgelieferte Skills liegen im Programmordner und werden nicht in das Profil kopiert.
2. Die bestehende Abstimmung ist geprüft: [BETA-UPGRADE.md](BETA-UPGRADE.md#abstimmung-mit-j11--exchange-statejson) sieht Skill-Dateien, Verlauf und `skill-state.json` ausdrücklich über dieselbe feste `files`-Liste mit Regeln und Größenlimits vor; [J11C-BACKUP.md](J11C-BACKUP.md) hält diese Erweiterung als nächsten Schritt fest. Die konkrete Ausgestaltung wird hier festgehalten; es ist keine Zustimmung zu einer neuen Formatnummer nötig, weil Format 2 dafür vorgesehen ist.
3. Das Sicherungskonzept erweitert **Format 2** um eine feste Pfadliste mit Regeln, Einzel- und Gesamtlimits. **Format 1 bleibt unverändert lesbar** (nur Datenbank). Alte Format-2-Sicherungen mit nur `exchange-state.json` oder leerer Liste bleiben lesbar. Ältere J11c-Programme lehnen erweiterte Format-2-Sicherungen mit Skill-Dateien als ungültiges Manifest ab, statt Dateien still zu übergehen.
4. Die Installationskennung in `exchange-state.json` und `skill-state.json` bleibt beim Wiederherstellen erhalten. Die offene Entscheidung zur Installationskennung auf einem zweiten Rechner wird **nicht** eigenmächtig geändert.

## Bestandsaufnahme

| Bestandteil | Ort | Inhalt / Format | Abhängigkeit | Bisher gesichert |
|---|---|---|---|---|
| `nexus.sqlite` | Profilordner | Datenbank mit Projekten, Rechten, Notizen, Aufträgen; Projekte können von projektbezogenen Skills referenziert werden | – | ja (Format 1 und 2) |
| `exchange-state.json` | Profilordner | Installationskennung, Herkunft, importierte Wissens- und Skill-Fassungen | `ExchangeStore`; Schema in `core/exchange-state.ts` | ja (J11c, Format 2) |
| `skill-state.json` | Profilordner | `nexus-skills-state`, Version 1, `installation` (UUID), `disabled` (max. 500 Skill-Kennungen, eindeutig); max. 64 KiB | `SkillLibrary`; deaktivierte mitgelieferte, eigene, importierte und archivierte Skills | nein |
| `skills/<id>/SKILL.md` | Profilordner | Eigene und importierte Skills, aktive und deaktivierte; JSON-Kopfzeile + Markdown, max. 8192 Bytes; keine weiteren Dateien im Ordner | `SkillLibrary`; Kennung nach `skillId`; `compatibility.rights` sind nur Hinweise | nein |
| `skill-archive/<id>/SKILL.md` | Profilordner | Archivierte eigene/importierte Skills, max. 8192 Bytes; keine weiteren Dateien im Ordner | `SkillLibrary`; Status `archived`; Verlauf bleibt unter `skill-history/<id>/` | nein |
| `skill-history/<id>/<zeit>-<rev>[-n].json` | Profilordner | Höchstens 20 Fassungen je Skill; JSON `nexus-skill-version`, Format 1, `id`, `revision`, `version`, `savedAt`, `reason` (`save`/`restore`/`import`), `text`; max. 16 KiB je Datei | `SkillLibrary`; `revision` = SHA-256 des normierten Skill-Texts | nein |
| Mitgelieferte Skills | Programmordner `skills/` | Neun gebündelte Skills; nicht Teil des Profils | Status wird nur über `skill-state.json` deaktiviert; Dateien bleiben unverändert | nicht nötig (Programmdateien) |

**Abhängigkeiten und Zuordnungen:**

- `skill-state.json` ordnet jeder Kennung den Status „deaktiviert“ zu; aktiv, deaktiviert und archiviert ergeben sich aus Dateiort (eigener Ordner, eigener Ordner + `disabled`, Archivordner). Deaktivierte mitgelieferte Skills haben keinen Eintrag im Profilordner; ihre Kennung steht nur in `skill-state.json`.
- `skills/<id>` enthält genau `SKILL.md`; Archivieren verschiebt nur diese Datei. Fremde Dateien im Skill- oder Archivordner werden von `SkillLibrary` abgewiesen und sind kein gültiger Bestand.
- Importierte Skills aus K10 liegen als eigene Datei in `skills/<id>/SKILL.md` und sind nach Import deaktiviert (`disabled`); importierte Fassungen aus J11 liegen in `exchange-state.json` mit Herkunft (`origin`). Beide Wege werden gesichert.
- Projektbezogene Skills tragen `scope: "project"` und `project` in ihrer Kopfzeile; die Projektliste liegt in `nexus.sqlite`. Rechte und Freigaben von Notizen/Positionen liegen in `nexus.sqlite`; Skill-Kompatibilitätsangaben (`compatibility.rights`, `providers`, `tools`) sind reine Metadaten und werden weder angewendet noch erhöht.
- Zugangsdaten liegen getrennt in `secrets/` und sind nicht Teil der Sicherung. Eine Sicherung mit erkanntem Schlüsselmuster in Skill-Daten wird abgewiesen.

## Abstimmung mit Claude NEXUS 1 und 2

- **Bestehende Zusage:** [BETA-UPGRADE.md](BETA-UPGRADE.md) (Claude NEXUS 2) nennt als nächsten Schritt ausdrücklich „Skill-Dateien, Verlauf und `skill-state.json` über dieselbe Liste“. [J11C-BACKUP.md](J11C-BACKUP.md) (unsere Übergabe an Claude NEXUS 1) nennt dieselbe Erweiterung als offenen Schritt. Claude NEXUS 1 hat die Aufteilung in [KOORDINATION.md](../ki-agenten/KOORDINATION.md) festgehalten (Dateien von J11 kommen mit J11 in die Sicherung).
- **Keine Änderung der Zusage:** Wir erweitern die feste Dateiliste von Format 2; Format 1 bleibt unverändert. Die Sicherung bleibt beim bestehenden Ablauf (`saveProfile`, `backupBeforeUpgrade`, `verifyProfile`, `restoreProfile`) und bei der getrennten Schlüsselspeicherung. Es gibt keine Schemaänderung an der Datenbank und keine Änderung an `core/main.ts`.
- **Zur Bestätigung durch NEXUS 1 und 2:** Konkrete Grenzen und Regeln (unten), insbesondere: Format bleibt 2 (keine neue Formatnummer), Gesamtgrenze 32 MiB und höchstens 2102 Seitendateien, Pfade nur aus fester Liste, keine Übernahme ungelisteter Dateien, Format 2 mit Skill-Einträgen wird von älteren J11c-Ständen abgewiesen. Falls NEXUS 1 oder 2 eine neue Formatnummer wünscht, ist das ein eigener kleiner Folgeauftrag.
- **Offene Kennungsfrage:** Die Entscheidung aus J11c (Installationskennung bleibt beim Wiederherstellen erhalten) wird unverändert übernommen und nicht geändert.

## Sicherungskonzept (Format 2 erweitert)

### Erlaubte Pfade und Grenzen

| Pfad (relativ zum Sicherungsordner) | Erlaubte Form | Einzelgrenze | Anzahl / Summe |
|---|---|---|---|
| `exchange-state.json` | fest | 5 MiB | höchstens 1 |
| `skill-state.json` | fest | 64 KiB | höchstens 1 |
| `skills/<id>/SKILL.md` | `id` nach `skillId`: `^[a-z][a-z0-9-]{0,47}$` | 8192 Bytes | zusammen mit `skill-archive` höchstens 100 |
| `skill-archive/<id>/SKILL.md` | wie oben | 8192 Bytes | zusammen mit `skills` höchstens 100 |
| `skill-history/<id>/<zeit>-<rev>[-n].json` | `id` wie oben; Dateiname `^[0-9]{14}-[a-f0-9]{12}(?:-[0-9]+)?\.json$` | 16 KiB | höchstens 20 je Skill, höchstens 100 Skill-Ordner |
| Gesamt | nur diese Liste | – | höchstens 2102 Dateien, zusammen höchstens 32 MiB |

- **Format 2** trägt weiterhin `files: [{ name, bytes, sha256 }]`; die Namen werden **nie** als Pfad aus dem Manifest verwendet. Jeder Name wird gegen die feste Liste geprüft und in feste Segmente zerlegt (`sideSpec`); der Zugriff erfolgt ausschließlich über `resolve`/`join` innerhalb des Profil- oder Sicherungsordners mit zusätzlicher Präfixprüfung.
- Manifestdatei höchstens 1 MiB (vorher 16 KiB), damit die Liste auch bei vielen Verlaufsdateien hineinpasst.
- Ein Eintrag mit unbekanntem Namen, falscher Endung, doppeltem Namen, Überschreitung von Einzel-, Anzahl- oder Gesamtgrenze oder fehlender `skill-state.json` bei vorhandenen Skill-/Archiv-/Verlaufseinträgen wird abgewiesen.

### Sichern (`saveProfile`, `backupBeforeUpgrade`)

1. **Snapshot vor dem Datenbank-Backup:** Der Profilordner wird über die festen Pfade gelesen und vollständig geprüft: `exchange-state.json` wie in J11c; `skill-state.json` (UTF-8, JSON, striktes Zustandsschema, Schlüsselmuster); jeder Skill `SKILL.md` (reguläre Einzeldatei, keine Verknüpfung, `nlink === 1`, Größe, UTF-8, `parseSkillText`, Kennung passt zum Ordner, Schlüsselmuster); jede Verlaufsdatei (reguläre Einzeldatei, Größe, JSON-Schema, SHA-256-Bindung von `text` an `revision`, `id` passt zu Ordner und Inhalt, Schlüsselmuster). Doppelte Kennungen zwischen `skills` und `skill-archive` werden abgewiesen.
2. **Verknüpfungen und Sonderfälle:** Die Wurzelordner `skills`, `skill-archive`, `skill-history` und ihre Unterordner werden mit `lstat` geprüft. Symbolische Links, Junctions, Sonderdateien, mehrfach verlinkte Dateien, fremde Dateien in Skill-/Archivordnern und unbekannte Einträge führen zum Abbruch. Es wird nichts außerhalb des Profilordners verfolgt. Fehlende Verzeichnisse sind erlaubt, solange kein Skill-Eintrag ohne `skill-state.json` besteht.
3. **Datenbank-Backup** wie bisher asynchron; danach wird der Snapshot erneut gelesen und geprüft. Hat sich `exchange-state.json` geändert, bleibt die J11c-Meldung „Austauschbestand hat sich während der Sicherung geändert. Sicherung erneut starten.“; hat sich ein Skill-Bestandteil geändert, lautet die Meldung „Skill-Daten haben sich während der Sicherung geändert. Sicherung erneut starten.“ Die Sicherung wird verworfen.
4. **Schreiben:** Neue Ordner wie bisher (`inNewFolder`, Rechte `0700`), Datenbank, dann die geprüften Seitendateien in fester Reihenfolge mit `flag: 'wx'`, Rechten `0600`, `flush` und SHA-256-Nachprüfung; Unterordner werden mit `0700` angelegt. Das Manifest wird zuletzt geschrieben. Bei jedem Fehler (auch `ENOSPC`) entfernt `inNewFolder` den neuen Ordner vollständig; die Meldung kommt über `explain` auf Deutsch („Der Speicherplatz reicht nicht aus…“). Ein vorhandener Zielordner wird nie überschrieben.

### Prüfen und Wiederherstellen (`verifyProfile`, `restoreProfile`)

- `verifyProfile` prüft Manifest (Struktur, feste Pfade, Grenzen), Datenbank (Größe, SHA-256, Integrität, Schema, bekannte Auslöser/Sichten) und jede gelistete Seitendatei: Vorhandensein, reguläre Einzeldatei (kein Symlink, `nlink === 1`), Größe und SHA-256 wie im Manifest, UTF-8/JSON/Skill-Schema/Verlaufsschema/Kennung und Schlüsselmuster. Symbole Links/Junctions an Wurzel- oder Unterordnern werden vor dem Lesen der Dateien abgewiesen, damit kein Pfad aus dem Sicherungsordner hinausführt.
- Im Format 2 wird jede Datei im verwalteten Bereich (`exchange-state.json`, `skill-state.json`, `skills/`, `skill-archive/`, `skill-history/`), die nicht im Manifest steht, abgewiesen („Sicherung enthält eine nicht aufgeführte Datei.“). Fehlt eine gelistete Datei, lautet die Meldung „Sicherung unvollständig.“.
- Format 1 bleibt wie bisher: nur Datenbank; Seitendateien in einem Format-1-Ordner werden nicht übernommen.
- `restoreProfile` schreibt zuerst die Datenbank, dann alle geprüften Seitendateien in einen **neuen** Ordner (feste Segmente, Rechte `0600`, `flag: 'wx'`, Prüfsumme erneut). Jeder Fehler (auch Speichermangel oder eine gesperrte Datei) entfernt den neuen Ordner vollständig. Das aktive Profil ist nie Ziel.
- **Keine Ausführung, keine Rechteänderung:** Die Wiederherstellung schreibt nur Bytes. Sie ruft weder `SkillLibrary`-Schreibmethoden noch Import-Übernahme oder Modell-/Werkzeugaufrufe auf, aktiviert keine deaktivierten oder archivierten Skills und ändert keine Rechte, Positionen oder Projektzuordnungen. Die Datenbank bleibt inhaltlich identisch; `disabled`-Liste, Archivstatus, Verlauf, Herkunft und `compatibility`-Metadaten bleiben erhalten.

### Grenzen und Datenschutz

- Keine Zugangsdaten: `secrets/` wird nicht kopiert; Schlüsselmuster in `exchange-state.json`, `skill-state.json`, `SKILL.md` oder Verlaufsdateien brechen Sicherung und Wiederherstellung ab. Das Manifest enthält keine Titel, Inhalte, Schlüssel oder absoluten Pfade.
- Eine absichtlich vollständig neu berechnete und neu versiegelte Sicherung (Datenbank, Dateien und Manifest) ist ohne Signatur nicht von einer gültigen Sicherung unterscheidbar. Das ist die allgemeine Grenze der Prüfsummenprüfung.
- Symbolische Links und Junctions werden auf Linux mit `symlinkSync` geprüft; echte Windows-Junctions und Windows-Dateisperren sind in dieser Linux-Cloud nicht prüfbar und bleiben als Plattformprüfung offen.
- Speichermangel (`ENOSPC`) wird im Test über einen kontrollierten Schreibfehler auf Dateiebene nachgestellt; ein wirklich voller Datenträger wird nicht verwendet.

## Wiederherstellungsmatrix (Entwurf, Tests folgen in Teilphase 2)

| Fall | Erwartetes Verhalten |
|---|---|
| Vollständiges Profil mit aktivem, deaktiviertem, archiviertem, importiertem und selbst erstelltem Skill, Verlauf, Zustand und Austauschdaten | Alle Dateien bytegleich wiederhergestellt; Status, Versionen, Verlauf, Herkunft, Rechtehinweise und `disabled`-Liste erhalten; Rechte `0600`; aktives Profil unverändert |
| Profil nur mit deaktivierten mitgelieferten Skills (`skill-state.json` ohne eigene Ordner) | Zustand gesichert und wiederhergestellt; deaktivierte mitgelieferte Skills bleiben deaktiviert |
| Profil ohne Skill-Dateien | Manifest mit leerer Liste (oder nur Austauschdatei); Wiederherstellung legt keine Skill-Ordner an |
| Ältere Format-1-Sicherung | Nur Datenbank wiederhergestellt; beiseitegelegte Seitendateien werden nicht übernommen |
| Ältere Format-2-Sicherung mit nur `exchange-state.json` | Weiterhin lesbar und wiederherstellbar (bestehende J11c-Tests) |
| Fehlende gelistete Datei | „Sicherung unvollständig.“; kein Zielordner |
| Nicht gelistete Datei im verwalteten Bereich | „Sicherung enthält eine nicht aufgeführte Datei.“; kein Zielordner |
| Nachträglich veränderte oder veraltete Datei | „Prüfsumme der Sicherung stimmt nicht.“ |
| Beschädigter Zustand, ungültiges Skill-Format, falsche Kennung, beschädigter Verlauf (jeweils mit passendem Manifest) | Abweisung als beschädigt/ungültig |
| Schlüssel in einer Skill-Datei, im Zustand oder Verlauf | Abweisung mit „Zugangsschlüssel“ |
| Datei über Einzelgrenze, zu viele Dateien, Gesamtgrenze überschritten | Abweisung als ungültiges Manifest bzw. „zu groß“ |
| Pfadausbruch (`..`, absolut, Backslash, unbekannte Endung, doppelte Namen) im Manifest | „Ungültiges Sicherungsmanifest.“; kein Zugriff außerhalb |
| Symbolische Links/Junctions an Wurzel, Unterordner oder Datei | Abweisung; keine Verfolgung nach außen; kein Zielordner |
| Gesperrte Skill- oder Zustandsdatei (`chmod 000`) | Klare Meldung mit „Kein Zugriff“; kein halber Ordner; nach Freigabe erfolgreich |
| Änderung eines Skill-Bestandteils während der Sicherung | Abbruch „während der Sicherung geändert“; kein Zielordner; Profil unverändert |
| Abbruch/Fehler während Sicherung oder Wiederherstellung (auch `ENOSPC`) | Neuer Ordner wird vollständig entfernt; alte Sicherung und aktives Profil unverändert |
| Schlüssel in `secrets/` | Nicht kopiert, nicht wiederhergestellt |
| Wiederherstellung | Keine Skill-Ausführung, keine automatische Aktivierung, keine zusätzlichen Rechte |

## Tests

Teilphase 2: Build, gezielte Tests und vollständiger Standardlauf `npm test` **ohne** `--testTimeout`; Ergebnisse werden hier eingetragen. Neue künstliche Testprofile in `tests/backup-skills.test.ts` und ein separater Speichermangel-Test (`vi.mock` auf `node:fs` für `ENOSPC`). Keine echten Nutzerdaten, keine Modellaufrufe.

## Fehlgeschlagene Wege und Entscheidungen

| Anlass | Wahl | Begründung / verworfene Alternative |
|---|---|---|
| Format | **Format 2 erweitert**, Format 1 bleibt lesbar | Bestehende Abstimmung „über dieselbe Liste“; alte Format-2-Sicherungen bleiben lesbar; alte J11c-Programme lehnen erweiterte Format-2-Sicherungen wegen der strengen Liste ab. Format 3 wäre ein unnötiger neuer Formatvertrag gewesen. |
| Erlaubte Pfade | Feste Regex-Liste, nie Manifestpfad direkt | Schutz vor Pfadausbruch und Zugriff außerhalb des Profil-/Sicherungsordners; gleiche `skillId`-Regel wie `SkillLibrary`. |
| Fehlende Dateien | Fehlende `skill-state.json`/Ordner erlaubt, solange kein Skill-Bestandteil vorhanden ist; sonst Abbruch | Vollständige Sicherung statt stiller Teilkopie; alte Profile ohne Skills bleiben gültig. |
| Beschädigte/unzulässige Dateien | Sicherung und Wiederherstellung brechen ab | Eine erfolgreiche Sicherung darf keine defekten oder fremden Dateien still weglassen; der Nutzer kann den Schaden zuerst beheben. |
| Zustand ohne passende Skills | Erlaubt | `disabled` kann mitgelieferte Skills nennen, deren Dateien im Programmordner liegen und im Profil fehlen. |
| Format der Verlaufsprüfung | `decodeSkillState`/`decodeSkillHistory` aus `core/skill-library.ts` exportiert und mitgenutzt | Ein gemeinsames Schema für App und Sicherung statt doppelter Prüfung; Verhalten von `SkillLibrary` bleibt gleich. |
| Gesamtgrenze | 32 MiB, höchstens 2102 Seitendateien, 100 Skills, 20 Verlaufsdateien je Skill | Entspricht den `SkillLibrary`-Grenzen und begrenzt Laufzeit/Speicher; die App erzeugt regulär deutlich kleinere Bestände. |
| Kennung | bleibt erhalten | Offene Entscheidung aus J11c wird nicht geändert; Kopie desselben Profils. |

## Offen

- **Bestätigung NEXUS 1/2:** Erweiterung von Format 2, die oben genannten Grenzen und Pfadregeln; altes J11c lehnt Skill-Sicherungen als ungültiges Manifest ab.
- **Format-2-Kompatibilität:** Bestehende Format-2-Sicherungen mit nur `exchange-state.json` bleiben lesbar; nach Integration mit J11c testen.
- **Windows-Junctions und Windows-Dateisperre:** hier nur Linux-Symlink und `chmod 000` prüfbar; auf Windows nachholen.
- **Electron-Sichtprüfung:** Sicherung/Wiederherstellung über die Oberfläche nicht in Electron geprüft; abgedeckt über `core/backup.ts` und Tests.
- **Sehr große Bestände:** Profile über 32 MiB Seitendaten oder über 100 Profil-Skills werden abgewiesen; ein solches Profil müsste zuerst bereinigt werden (Grenze dokumentiert).
- **`KOORDINATION.md`, `core/main.ts`, `shared/api.ts`:** nicht geändert (gemeinsame Dateien bzw. kein Bedarf); `core/main.ts` nutzt unverändert `saveProfile`/`verifyProfile`/`restoreProfile`.

## Übergaben

- **Claude NEXUS 1:** Branch `freebuff/j11d-skill-backup` auf Basis `freebuff/j11c-backup` (`267698a…`). Bitte Format-2-Erweiterung und Grenzen bestätigen und nach J11c integrieren. `main` bleibt unverändert; kein Force-Push.
- **Claude NEXUS 2:** Die in [BETA-UPGRADE.md](BETA-UPGRADE.md) zugesagte Aufnahme der Skill-Dateien ist umgesetzt; keine Änderung an `core/main.ts`, Datenbankschema oder Schlüsselspeicher. Bitte Grenzen prüfen.
- **Kennungsfrage:** unverändert offen; Entscheidung „bleibt erhalten“ wird nicht eigenmächtig geändert.

## Nachweise und Reproduktion

Basis: lokaler Branch `freebuff/j11d-skill-backup` von `origin/freebuff/j11c-backup` `267698a09e4256bc215a453fbf6ddd3f745c6ef1` (Tree `b90d48eea9826c25dccd148489c9f46f4303c158`). Worktree `j11d-skill-backup`, `node_modules` als Symlink (nicht versioniert). Zwischenstände werden auf den eigenen Branch gepusht; Remote-Prüfung mit `git ls-remote` und `git fetch` folgt je Teilphase.
