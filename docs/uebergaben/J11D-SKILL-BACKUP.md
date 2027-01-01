# J11D-SKILL-BACKUP · Vollständige Skill-Sicherung und Wiederherstellung

Branch: `freebuff/j11d-skill-backup` · Basis: `freebuff/j11c-backup` (`267698a…`, Tree `b90d48ee…`)
Status: Teilphase 2 und Beta-8-Prüfung abgeschlossen · Umsetzung, Tests und Matrix · bereit zur Integration nach J11c
Übergabe an: Claude NEXUS 1 · Abstimmung mit: Claude NEXUS 1 und Claude NEXUS 2 · Kein Merge nach `main`

## Ergebnis in Kürze (Teilphase 1)

1. Die dauerhaft benötigten Skill-Daten im Profilordner sind erfasst: `skill-state.json`, `skills/`, `skill-archive/` und `skill-history/`. Dazu kommen die bereits in J11c gesicherten Abhängigkeiten: `exchange-state.json` für importierte Skill-Fassungen und Herkunft, `nexus.sqlite` für Projekte, Rechte und Notizen. Mitgelieferte Skills liegen im Programmordner und werden nicht in das Profil kopiert.
2. Die bestehende Abstimmung ist geprüft: [BETA-UPGRADE.md](BETA-UPGRADE.md#abstimmung-mit-j11--exchange-statejson) sieht Skill-Dateien, Verlauf und `skill-state.json` ausdrücklich über dieselbe feste `files`-Liste mit Regeln und Größenlimits vor; [J11C-BACKUP.md](J11C-BACKUP.md) hält diese Erweiterung als nächsten Schritt fest. Die konkrete Ausgestaltung wird hier festgehalten; es ist keine Zustimmung zu einer neuen Formatnummer nötig, weil Format 2 dafür vorgesehen ist.
3. Das Sicherungskonzept erweitert **Format 2** um eine feste Pfadliste mit Regeln, Einzel- und Gesamtlimits. **Format 1 bleibt unverändert lesbar** (nur Datenbank). Alte Format-2-Sicherungen mit nur `exchange-state.json` oder leerer Liste bleiben lesbar. Ältere J11c-Programme lehnen erweiterte Format-2-Sicherungen mit Skill-Dateien als ungültiges Manifest ab, statt Dateien still zu übergehen.
4. Die Installationskennung in `exchange-state.json` und `skill-state.json` bleibt beim Wiederherstellen erhalten. Die offene Entscheidung zur Installationskennung auf einem zweiten Rechner wird **nicht** eigenmächtig geändert.
5. Die Umsetzung ist abgeschlossen und geprüft: `core/backup.ts` sichert und wiederherstellt alle vier Bestandteile nach dem Konzept; `core/skill-library.ts` liefert die gemeinsamen Prüfungen. Build bestanden, gezielte Tests 5 Dateien mit 98 Tests bestanden, vollständiger Standardlauf `npm test` **ohne** Zeitlimit-Erhöhung: 70 Dateien, **687 bestanden, 3 übersprungen**, Exit 0. Keine fehlgeschlagenen Tests im Endstand.

## N05b · Prüfung Teilaufgabe 1 (verschachtelte Pfade, Umlaute, leere Dateien)

- Neue Regressionstests `tests/backup-skills-edge.test.ts` (21 Tests). Profil-, Sicherungs- und Wiederherstellungsordner liegen in verschachtelten Pfaden mit Umlauten (`über/prüfungen/profil-ä`, `sicherungen/tief/sicherung-ü`, `wiederherstellungen/tief/kopie-ö`). Gesichert und wiederhergestellt werden ein aktiver Skill mit Verlauf, ein archivierter Skill und Umlaute in Name, Beschreibung, Zweck und Inhalt. Die Dateiliste und der SHA-256 jeder verwalteten Datei werden zwischen Ausgangsprofil, Manifest, Sicherung und Wiederherstellung verglichen; leere unverwaltete Dateien und Ordner im Profilstamm bleiben außen vor.
- Verschachtelte Ordner und Umlaut-Ordner in `skills/`, `skill-archive/` und `skill-history/` werden abgewiesen. Leere aktive/archivierte `SKILL.md`, leerer Zustand und leerer Verlauf werden weder gesichert noch wiederhergestellt. Manifestpfade mit Umlaut oder Zusatzebene werden als „Ungültiges Sicherungsmanifest.“ abgewiesen.
- Keine Änderung an `core/backup.ts`, am Format oder an der bestehenden Abstimmung mit Claude NEXUS 2.
- Prüfung: `npm run build` bestanden; `npx vitest run tests/backup-skills-edge.test.ts` **21/21 bestanden**; vollständiger Standardlauf `npm test` ohne Zeitlimit: **71 Dateien, 708 bestanden, 3 übersprungen**, Exit 0, 86,45 s; `git diff --check` Exit 0.

## N05b · Prüfung Teilaufgabe 2 (fehlerhafte Archive, Links, Abbruch)

- Neue Regressionstests `tests/backup-skills-robust.test.ts` (20 Tests) und Erweiterung von `tests/backup-skills-space.test.ts` auf 4 Tests.
- Fehlerhafte Archive: beschädigte, leere oder fehlende Archivdatei, fremde Datei oder verschachtelter Ordner, falsche Kennung, doppelte Kennung zwischen `skills` und `skill-archive` sowie Größe 0 im Manifest werden in Quelle und Sicherung abgewiesen. Bestehende Daten, das isolierte Ziel und das aktive Profil bleiben unverändert.
- Links: symbolische Links auf Archivdatei, Archivordner, Verlauf, Zustand und Sicherungseinträge sowie verschachtelte Links und Hardlinks werden in Quelle und Sicherung abgewiesen; es wird nicht nach außen gefolgt und kein Zielordner angelegt.
- Abbruch im isolierten Ziel: Ein bestehendes Ziel wird nicht überschrieben. Ein Fehlschlag nach bereits geschriebenen Dateien entfernt nur den neuen Zielordner und erhält Nachbardaten sowie das Ausgangsprofil. Eine Änderung der Archivdatei während der Sicherung bricht ab; danach ist ein erfolgreicher Lauf möglich.
- **Abstimmung mit Claude NEXUS 2:** Die bestehende Zusage in [BETA-UPGRADE.md](BETA-UPGRADE.md) (Skill-Dateien über dieselbe feste `files`-Liste, Format 2) gilt unverändert. In dieser Teilaufgabe wurden nur Tests ergänzt; `core/backup.ts`, Format, Grenzen und Kennungsentscheidung wurden nicht geändert. Bitte die dokumentierten Grenzen bestätigen; eine neue Änderung an gemeinsamem Backup-Code liegt nicht vor.
- Prüfung: `npm run build` bestanden; gezielt 3 Dateien **45/45 bestanden**; vollständiger Standardlauf `npm test` ohne Zeitlimit: **72 Dateien, 729 bestanden, 3 übersprungen**, Exit 0, 76,19 s; `git diff --check` Exit 0.

## Beta 8 · Prüfung Projekt-/Profilzustände, unvollständige Sicherungen und J08

- **Neue Regressionstests `tests/backup-profile-states.test.ts` (5 Tests):**
  - Mehrere Projekt- und Profilzustände: drei Projektordner (darunter Umlaute und Leerzeichen im Pfad), Sitzungsschreibfreigabe, Rechteausnahmen je Projekt, Position und Agent, zwei Notizen und ein projektbezogener Skill werden gesichert, geprüft und in einen neuen Ordner wiederhergestellt. Manifestgröße und SHA-256 der Datenbank sowie Größe und SHA-256 aller Seitendateien werden geprüft. Projektdateien gelangen nicht in die Sicherung; aktives Profil und Projektordner bleiben unverändert; eine nach der Sicherung angelegte Notiz bleibt nur im aktiven Profil. Nach der Wiederherstellung sind Projekte, Rechte, Team, Notizen und Projekt-Skill erhalten; die Sitzungsschreibfreigabe ist wie bisher nicht Teil des Profils (schreibgeschützt).
  - Fehlender und verschobener Projektordner: Ein Projektordner wird gelöscht, ein anderer verschoben. Sicherung und Wiederherstellung gelingen; Projekteinträge und Rechte bleiben erhalten; die Projektordner werden weder kopiert noch neu angelegt und der verschobene Ordner bleibt unverändert.
  - Unvollständige oder beschädigte Sicherungen mit vorhandenen Seitendateien und bestehendem Ziel: fehlendes Manifest, fehlende Datenbank, abgeschnittenes Manifest. `verifyProfile` und `restoreProfile` weisen mit klarer Meldung ab; ein bestehendes Ziel mit `bestand.txt` bleibt unverändert; der neue Ordner wird nicht angelegt; aktive Datenbank und Seitendateien bleiben bytegleich.
- **Bestandsprüfung der Backup-Punkte 1–7:** J11d und die vollständige Skill-Sicherung sind durch `backup-skills*.test.ts` und `backup-exchange.test.ts` belegt. Projekt- und Profilzustände durch `backup.test.ts`, `backup-skills.test.ts` und die neuen Tests. Fehlende, beschädigte und unvollständige Sicherungen durch die Schadensmatrizen in `backup.test.ts` (11 Fälle), `backup-skills.test.ts`, `backup-skills-robust.test.ts` sowie die neuen Fälle. Abbruch während der Wiederherstellung durch `backup-skills-space.test.ts` (4 Tests, Fehlschlag nach bereits geschriebener Datenbank und Skill-Datei, Nachbardaten erhalten) und `backup-skills-robust.test.ts` (bestehendes isoliertes Ziel). Prüfsummen und Datenvollständigkeit durch Manifest-/SHA-256-Vergleiche in allen Dateien sowie Datenbankintegrität in `backup.test.ts`. Umlaute, Sonderzeichen und verschachtelte Pfade durch `backup-skills-edge.test.ts` (21 Tests) und die neuen Projekttests. Datenerhalt bei Fehlern durch die Fehlermatrizen und die neuen Tests.
- **J08 separat geprüft:** Remote-Branch `freebuff/j08-konflikte` steht auf `1ebc57a7fdc764cc65c48dbca4fda65f37628a9c`; Code-Merge `8d9ee40a37374c5e41f316f10a1a64c43c9d40ed` (Tree `5d5432a1096b612a6017c7dc3f85ceee76b6987f`), Doku-Baum `b10803fc3068225a481b1a23313b85e3a3404bdd`. `core/git.ts` (Blob `0aa9d3f29117f4ee5c41649dcc77cfe4e4a12713`) und `tests/git.test.ts` (Blob `b68cefa7b0fe821b9458dcaaaec846d4dc95cd58`, 46 Tests) liegen direkt auf dem Branch. `npx vitest run tests/git.test.ts` = **46/46 bestanden**. Die J08-Übergabe wurde auf dem J08-Branch um den Beta-8-Prüfvermerk ergänzt. `main` steht inzwischen auf `202e7b229778a3cb1c42a94b860448caa0e27a74` (PR #17, L05b); die `KOORDINATION.md` dort nennt J08 noch veraltet als „wartet auf zwei fehlende Dateien“ – Claude 1 als Pfleger der zentralen Dokumente wurde in der J08-Übergabe darauf hingewiesen. Keine Vermischung mit J11d.
- **Änderungen in dieser Beta-8-Teilphase:** nur Tests und Übergabedokumentation; `core/backup.ts`, `core/skill-library.ts`, Format, Grenzen und Datenbankschema unverändert. Keine neue Abstimmung zu gemeinsamem Code nötig, weil kein gemeinsamer Code geändert wurde. Keine echten Nutzerprofile, keine Zugangsdaten, keine Modellaufrufe.
- **Prüfung:** `npm run build` bestanden; gezielter Lauf 7 Backup-Testdateien **131/131 bestanden**; vollständiger Standardlauf `npm test` ohne Zeitlimit-Erhöhung: **73 Dateien, 734 bestanden, 3 übersprungen**, Exit 0, 72,66 s; `git diff --check` Exit 0. Die 3 übersprungenen Tests sind die unveränderten Umgebungs-Skips (`profile`, `clone`, `hostile-git`).
- **Nachtrag Branchstand nach Übernahme von `main`:** Auf dem Remote-Branch wurden nach dem Test-Commit `ca783ee` die Vorbereitung `b66114a` und die Übernahme von `origin/main` `202e7b2` (Schema 10) als `2433a590d2204079a305f71cf5406fa02da7b868` eingefügt; unsere Doku-Commits liegen darauf. Auf dem Stand `3dd093ace2f9365efc2a00d8290128d9814946de` wurden Build und Tests erneut geprüft: Build bestanden; 7 Backup-Testdateien **131/131 bestanden**; vollständiger Standardlauf **89 Dateien, 870 bestanden, 1 fehlgeschlagen, 4 übersprungen**. Der eine Fehler ist `tests/graph-texts.test.ts > liefert nur Texte, die der Graph selbst zeigt` (`TypeError: Provided value cannot be bound to SQLite parameter 1` in `core/graph.ts:52`) und tritt identisch auf `main` `202e7b2` auf; er gehört nicht zu J11d/Backup und wurde von Freebuff 2 nicht geändert. `core/backup.ts` ist gegenüber `b7cce4e` unverändert. Claude 1 sollte den Fehler auf `main` beheben, bevor die Gesamtsuite als grün gilt.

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

## Erweiterte Sicherungs- und Wiederherstellungsmatrix (durch Tests belegt)

| Fall | Erwartetes Verhalten | Beleg |
|---|---|---|
| Vollständiges Profil mit aktivem, deaktiviertem, archiviertem, importiertem und selbst erstelltem Skill, Verlauf, Zustand und Austauschdaten | Alle Dateien bytegleich wiederhergestellt; Status, Versionen, Verlauf, Herkunft, Rechtehinweise und `disabled`-Liste erhalten; Rechte `0600`; aktives Profil unverändert; frühere Fassung aus dem Verlauf wiederherstellbar | `backup-skills.test.ts` · vollständiges Profil |
| Profil nur mit deaktivierten mitgelieferten Skills (`skill-state.json` ohne eigene Ordner) | Zustand gesichert und wiederhergestellt; deaktivierte mitgelieferte Skills bleiben deaktiviert | `backup-skills.test.ts` · nur Zustand |
| Profil ohne Skill-Dateien | Manifest mit leerer Liste; Wiederherstellung legt keine Skill-Ordner an | `backup-skills.test.ts` · leere Dateiliste |
| Ältere Format-1-Sicherung | Nur Datenbank wiederhergestellt; beiseitegelegte Seitendateien werden nicht übernommen | `backup-skills.test.ts` · Format 1 |
| Ältere Format-2-Sicherung mit nur `exchange-state.json` | Weiterhin lesbar und wiederherstellbar | bestehende J11c-Tests `tests/backup-exchange.test.ts` (17 Tests) |
| Fehlende gelistete Datei (`SKILL.md`, Archiv, Verlauf, Zustand) | „Sicherung unvollständig.“; kein Zielordner; aktives Profil unverändert | `backup-skills.test.ts` · Fehlmatrix |
| Skill-Einträge ohne `skill-state.json` (auch wenn Manifest und Datei nachträglich angepasst wurden) | „unvollständig“; kein Zielordner | `backup-skills.test.ts` · Zustand fehlt |
| Nicht gelistete Datei, nicht gelisteter Skill-Ordner oder nicht gelistete Verlaufsdatei | „Sicherung enthält eine nicht aufgeführte Datei.“; kein Zielordner | `backup-skills.test.ts` · Fehlmatrix |
| Nachträglich veränderte oder veraltete Datei | „Prüfsumme der Sicherung stimmt nicht.“ | `backup-skills.test.ts` · Fehlmatrix |
| Beschädigter Zustand (JSON, doppelte Kennung), ungültiges Skill-Format, falsche Kennung, beschädigter Verlauf (jeweils mit passendem Manifest und passender Prüfsumme) | Abweisung als beschädigt/ungültig | `backup-skills.test.ts` · Fehlmatrix |
| Schlüssel in einer Skill-Datei oder im Zustand (mit passendem Manifest); Schlüssel in der Quelle | Abweisung mit „Zugangsschlüssel“ bzw. „vermutlich einen Zugangsschlüssel“ | `backup-skills.test.ts` · Fehlmatrix und Quellmatrix |
| Quellfehler: beschädigte Skill-/Verlaufsdatei, fremde Datei, fremder Verlaufsname, falscher Eintrag, zu große Skill-Datei, fehlender Zustand, doppelte Kennung in Skill und Archiv | Abbruch der Sicherung; kein Zielordner; Datenbank unverändert | `backup-skills.test.ts` · Quellmatrix |
| Datei über Einzelgrenze, mehr als 20 Verlaufsdateien je Skill, mehr als 100 Skills, Gesamtgrenze 32 MiB überschritten | Abweisung als ungültiges Manifest bzw. „zu groß“ | `backup-skills.test.ts` · Manifestmatrix und Gesamtgrenze |
| Pfadausbruch (`..`, absolut, Backslash, unbekannte Endung, doppelte Namen) im Manifest | „Ungültiges Sicherungsmanifest.“; kein Zugriff außerhalb; keine Datei außerhalb angelegt | `backup-skills.test.ts` · Manifestmatrix |
| Symbolische Links an Datei oder Ordner in der Quelle; verknüpfte Datei oder verknüpfter Eintrag in der Sicherung; mehrfach verlinkte Datei | Abweisung; keine Verfolgung nach außen; kein Zielordner | `backup-skills.test.ts` · Symlink-/Hardlink-Tests (Linux, `skipIf win32`) |
| Gesperrte Zustands- oder Skill-Datei (`chmod 000`) | Klare Meldung mit „Kein Zugriff“; kein halber Ordner; nach Freigabe erfolgreich | `backup-skills.test.ts` · Sperrtest (`skipIf win32` und Root) |
| Änderung von Skill-Datei, Zustand oder Verlauf während der Sicherung | Abbruch „während der Sicherung geändert“; kein Zielordner; Datenbank unverändert | `backup-skills.test.ts` · Änderungsmatrix |
| Fehlgeschlagene Sicherung vor dem Upgrade | Vorige Sicherung bleibt unverändert; kein `.neu`-Rest | `backup-skills.test.ts` · `backupBeforeUpgrade` |
| Schlüssel in `secrets/` | Nicht kopiert, nicht in Manifest/Datenbank, nicht wiederhergestellt; aktives Profil unverändert | `backup-skills.test.ts` · `secrets/` |
| Speichermangel (`ENOSPC`) beim Schreiben von `SKILL.md` oder `manifest.json` (Sicherung) bzw. `SKILL.md` (Wiederherstellung) | Meldung mit „Speicherplatz“; neuer Ordner vollständig entfernt; aktives Profil unverändert; danach erfolgreich | `backup-skills-space.test.ts` (3 Tests, `vi.mock('node:fs')`) |
| Wiederherstellung | Keine Skill-Ausführung, keine automatische Aktivierung, keine zusätzlichen Rechte; deaktivierte und archivierte Skills bleiben außen vor; Notiz-Freigaben bleiben leer | `backup-skills.test.ts` · vollständiges Profil |

## Tests

Alle Testprofile sind künstlich in temporären Ordnern; keine echten Nutzerdaten, keine Zugangsdaten, keine Modellaufrufe.

- **Neue Tests:** `tests/backup-skills.test.ts` (49 Tests: vollständiges Profil, Zustand-only, leere Dateiliste, Format 1, Fehlmatrix mit 16 Fällen, Zustand fehlt, Manifestmatrix mit 9 Fällen, Verlaufsanzahl und Gesamtgrenze, Quellmatrix mit 10 Fällen, Änderungsmatrix mit 3 Fällen, `backupBeforeUpgrade`, `secrets/`, Symlink-/Hardlink-Tests, Sperrtest), `tests/backup-skills-space.test.ts` (3 Tests mit `vi.mock('node:fs')` für `ENOSPC`) und `tests/backup-skills-edge.test.ts` (21 Tests für N05b-Teilaufgabe 1: verschachtelte Pfade/Umlaute, Dateilisten-/SHA-256-Vergleich, leere geschützte Dateien, unzulässige Manifestpfade). N05b-Teilaufgabe 2 ergänzt `tests/backup-skills-robust.test.ts` (20 Tests für fehlerhafte Archive, Links und Abbruch) und erweitert `tests/backup-skills-space.test.ts` auf 4 Tests (Abbruch nach teilweise geschriebenen Dateien). Beta 8 ergänzt `tests/backup-profile-states.test.ts` (5 Tests für mehrere Projekt-/Profilzustände, fehlende/verschobene Projektordner und unvollständige Sicherungen mit Seitendateien und bestehendem Ziel).
- **Gezielter Lauf:** 5 Dateien (`backup-skills`, `backup-skills-space`, `backup`, `backup-exchange`, `skill-library`): **98 Tests bestanden**, 0 fehlgeschlagen.
- **Build:** `npm run build` bestanden (Exit 0).
- **Vollständiger Standardlauf:** `npm test` **ohne** `--testTimeout` oder andere Zeitlimit-Erhöhung: **70 Dateien, 687 bestanden, 3 übersprungen**, Exit 0, Dauer 39,22 s. Die 3 übersprungenen Tests sind die unveränderten Umgebungs-Skips aus J11c: `tests/profile.test.ts` (Windows-Dateisperre), `tests/clone.test.ts` (`taskkill`), `tests/hostile-git.test.ts` (`git.exe`). Keine fehlgeschlagenen Tests im Endstand.
- **Diff-Prüfung:** `git diff --check` ohne Beanstandung (Exit 0).
- **Fehlversuche im Entwicklungsgang:** siehe [[FEHLER-UND-LOESUNGEN]] F-14 (fehlender `renameSync`-Import im ersten Build; zwei Testaufbaufehler in der ersten Testrunde, keine gelockerte Prüfung).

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
| Erster Build | Fehlender Import `renameSync` in `core/backup.ts` ergänzt | Bestehender Code rief `renameSync` bereits auf; der Neuschrieb hatte den Import vergessen. Behoben, Build bestanden. |
| Erste Testrunde | Zwei Testaufbaufehler korrigiert: alte Testdatenbank vor `oldProfile` entfernt; fehlenden Ordner vor Kopie angelegt und Symlink vor Zweitprüfung durch echte Datei ersetzt | Die Produktprüfung war korrekt; die Tests bereiteten den Zustand nicht sauber vor. Keine Assertion gelockert. |

## Offen

- **Bestätigung NEXUS 1/2:** Erweiterung von Format 2, die oben genannten Grenzen und Pfadregeln; altes J11c lehnt Skill-Sicherungen als ungültiges Manifest ab.
- **Format-2-Kompatibilität:** Bestehende Format-2-Sicherungen mit nur `exchange-state.json` bleiben lesbar; durch die bestehenden J11c-Tests in diesem Lauf belegt. Nach Integration mit J11c erneut prüfen.
- **Windows-Junctions und Windows-Dateisperre:** hier nur Linux-Symlink und `chmod 000` prüfbar; auf Windows nachholen.
- **Electron-Sichtprüfung:** Sicherung/Wiederherstellung über die Oberfläche nicht in Electron geprüft; abgedeckt über `core/backup.ts` und Tests. Die Oberfläche wurde nicht visuell angesehen.
- **Sehr große Bestände:** Profile über 32 MiB Seitendaten oder über 100 Profil-Skills werden abgewiesen; ein solches Profil müsste zuerst bereinigt werden (Grenze dokumentiert).
- **`KOORDINATION.md`, `core/main.ts`, `shared/api.ts`:** nicht geändert (gemeinsame Dateien bzw. kein Bedarf); `core/main.ts` nutzt unverändert `saveProfile`/`verifyProfile`/`restoreProfile`.
- **Graph-Textfehler auf `main`:** `tests/graph-texts.test.ts > liefert nur Texte, die der Graph selbst zeigt` schlägt auf `main` `202e7b2` und auf dem J11d-Branch fehl; nicht Teil von J11d, Claude 1 zur Behebung.

## Übergaben

- **Claude NEXUS 1:** Branch `freebuff/j11d-skill-backup` auf Basis `freebuff/j11c-backup` (`267698a…`), Stand mit Umsetzung, Tests und Matrix; `origin/main` `202e7b2` (Schema 10) wurde auf dem Branch übernommen. Bitte Format-2-Erweiterung und Grenzen bestätigen und nach J11c integrieren. `main` bleibt unverändert; kein Force-Push.
- **Claude NEXUS 2:** Die in [BETA-UPGRADE.md](BETA-UPGRADE.md) zugesagte Aufnahme der Skill-Dateien ist umgesetzt; keine Änderung an `core/main.ts`, Datenbankschema oder Schlüsselspeicher. Bitte Grenzen prüfen. N05b-Teilaufgabe 2 hat nur Tests ergänzt; keine neue Änderung an `core/backup.ts` oder am Format.
- **Kennungsfrage:** unverändert offen; Entscheidung „bleibt erhalten“ wird nicht eigenmächtig geändert.

## Nachweise und Reproduktion

Basis: lokaler Branch `freebuff/j11d-skill-backup` von `origin/freebuff/j11c-backup` `267698a09e4256bc215a453fbf6ddd3f745c6ef1` (Tree `b90d48eea9826c25dccd148489c9f46f4303c158`). Worktree `j11d-skill-backup`, `node_modules` als Symlink (nicht versioniert). Teilphase 1 wurde als Remote-Commit `90194383c851ebfe081e87fda28b620c9a12d6ea` (Tree `c6b765b1a9c33a2a54f7a5ec7da7fdb037045da6`) gepusht und per `git fetch`/`git diff` geprüft. Der Endstand mit Code, Tests und Doku wird auf denselben Branch gepusht; Remote-Commit und Tree-Prüfung werden nach dem Push in [[CHRONIK]] und in der Übergabe ergänzt. `main` und `freebuff/j11c-backup` bleiben unverändert.
