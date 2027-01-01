---
typ: aufgabe
agent: Freebuff-2
plattform: Freebuff
hauptchat: "[[NEXUS 1]]"
aufgabe: J11d-Skill-Backup
branch: freebuff/j11d-skill-backup
basis_commit: "267698a09e42"
erstellt: 2027-01-01
aktualisiert: 2027-01-01
tags:
  - nexus
  - freebuff-2
  - sicherung
  - skills
  - j11d
---

# J11d · Vollständige Skill-Sicherung und Wiederherstellung

Folgebranch `freebuff/j11d-skill-backup` auf Basis von `freebuff/j11c-backup` (`267698a…`). Auftrag: sämtliche dauerhaft benötigten Skill-Daten (`skill-state.json`, `skills/`, `skill-archive/`, `skill-history/`) sichern und wiederherstellen, einschließlich aktiver, deaktivierter, archivierter, importierter und selbst erstellter Skills. Kein Merge nach `main`, kein Force-Push, keine echten Nutzerprofile, keine Zugangsdaten.

## Teilphase 1 · Bestandsaufnahme und Konzept

- Bestandteile und Abhängigkeiten erfasst: `skill-state.json` (Zustand, `disabled`-Liste, Skill-Installationskennung), `skills/<id>/SKILL.md` (eigene/importierte Skills), `skill-archive/<id>/SKILL.md` (archiviert), `skill-history/<id>/…json` (bis 20 Fassungen je Skill), dazu als Abhängigkeiten `exchange-state.json` (importierte Fassungen/Herkunft) und `nexus.sqlite` (Projekte, Rechte, Notizen). Mitgelieferte Skills liegen im Programmordner.
- Abstimmung geprüft: [BETA-UPGRADE.md](../../../uebergaben/BETA-UPGRADE.md#abstimmung-mit-j11--exchange-statejson) sieht Skill-Dateien über dieselbe feste `files`-Liste vor; [J11C-BACKUP.md](../../../uebergaben/J11C-BACKUP.md) nennt die Erweiterung als nächsten Schritt.
- Konzept: Format 2 wird um feste Pfadliste erweitert (Format 1 bleibt lesbar). Regeln: nur `SKILL.md` in `skills`/`skill-archive`, Verlaufsdateinamen mit Zeit/Revision, nur `skillId`-Kennungen; Einzelgrenzen 5 MiB (Austausch), 64 KiB (Zustand), 8192 B (Skill), 16 KiB (Verlauf); höchstens 100 Profil-Skills, 20 Verlaufsdateien je Skill, 2102 Seitendateien, 32 MiB gesamt; Manifest höchstens 1 MiB. Pfade werden aus dem Manifest nie direkt als Pfad verwendet.
- Offene Entscheidung zur Installationskennung auf einem zweiten Rechner bleibt unverändert (Kennung bleibt erhalten; keine eigenmächtige Änderung).
- Dokumente: [docs/uebergaben/J11D-SKILL-BACKUP.md](../../../uebergaben/J11D-SKILL-BACKUP.md), [[2027-01-01-j11d-skill-backup]], [[INDEX]], [[CHRONIK]], [[OFFENE-PUNKTE]].

## Teilphase 2 · Umsetzung und Tests

- **`core/backup.ts`:** Format 2 um feste Pfadliste erweitert (`sideSpec`, `scanProfile`, `checkSkillBytes`, `validateManifest`, `checkUnlisted`, `readBackupSkill`, `writeSideFiles`); `saveProfile`/`backupBeforeUpgrade` prüfen vor und nach dem Datenbank-Backup, schreiben Seitendateien mit `0600`/`0700` und Manifest zuletzt; `verifyProfile`/`restoreProfile` prüfen Manifest, Symbole Links/Junctions, Dateien, Größen, SHA-256, UTF-8/JSON/Schema/Kennung und Schlüsselmuster und schreiben nur Bytes in einen neuen Ordner. Jeder Fehler entfernt den neuen Ordner; `ENOSPC` wird über `explain` als „Speicherplatz“ gemeldet. `secrets/` bleibt außen vor.
- **`core/skill-library.ts`:** `skillStateMaxBytes`, `skillHistoryMaxBytes`, `skillMaxInventory`, `decodeSkillState`, `decodeSkillHistory` exportiert; `SkillLibrary` nutzt dieselben Prüfungen. `core/main.ts` und Datenbankschema unverändert.
- **Tests:** `tests/backup-skills.test.ts` (49 Tests, künstliche Profile, Wiederherstellungs-/Manifest-/Quell-/Änderungsmatrix, Symlink-/Hardlink- und Sperrtests) und `tests/backup-skills-space.test.ts` (3 Tests, `ENOSPC` per `vi.mock('node:fs')`). Format-1- und Format-2-Kompatibilität geprüft.
- **Ergebnisse:** Build bestanden; gezielter Lauf 5 Dateien, **98 bestanden**; vollständiger Standardlauf `npm test` **ohne** `--testTimeout`: **70 Dateien, 687 bestanden, 3 übersprungen**, Exit 0, 39,22 s; `git diff --check` Exit 0. Die 3 Skips sind die unveränderten Windows-Umgebungsskips (`profile`, `clone`, `hostile-git`). Keine fehlgeschlagenen Tests im Endstand.
- **Dokumentation:** [docs/uebergaben/J11D-SKILL-BACKUP.md](../../../uebergaben/J11D-SKILL-BACKUP.md) mit erweiterter Sicherungs- und Wiederherstellungsmatrix, Tests, Fehlversuchen und offenen Punkten; [[2027-01-01-j11d-skill-backup]], [[INDEX]], [[CHRONIK]], [[OFFENE-PUNKTE]], [[FEHLER-UND-LOESUNGEN]] F-14.

## N05b · Prüfung Teilaufgabe 1 (verschachtelte Pfade, Umlaute, leere Dateien)

- Neue Tests `tests/backup-skills-edge.test.ts` (21): Profil-, Sicherungs- und Wiederherstellungspfade verschachtelt und mit Umlauten; Vergleich der Dateiliste und SHA-256 jeder verwalteten Datei zwischen Ausgangsprofil, Manifest, Sicherung und Wiederherstellung; unverwaltete leere Dateien bleiben außen vor; verschachtelte/Umlaut-Ordner und leere geschützte Dateien werden in Quelle und Sicherung abgewiesen; unzulässige Manifestpfade mit Umlaut oder Zusatzebene abgewiesen.
- Keine Änderung an `core/backup.ts`, am Format oder an der Abstimmung mit Claude NEXUS 2.
- Prüfung: Build bestanden; gezielt **21/21**; vollständiger Standardlauf `npm test` ohne Zeitlimit **71 Dateien, 708 bestanden, 3 übersprungen**, Exit 0, 86,45 s; `git diff --check` Exit 0.
- Doku: [docs/uebergaben/J11D-SKILL-BACKUP.md](../../../uebergaben/J11D-SKILL-BACKUP.md), [[2027-01-01-j11d-skill-backup]], [[CHRONIK]], [[INDEX]], [[OFFENE-PUNKTE]].

## N05b · Prüfung Teilaufgabe 2 (fehlerhafte Archive, Links, Abbruch)

- Neue Tests `tests/backup-skills-robust.test.ts` (20) und Erweiterung `tests/backup-skills-space.test.ts` auf 4 Tests: fehlerhafte Archive, Links (Symlinks/Hardlinks, verschachtelt) in Quelle und Sicherung, Abbruch mit bestehendem oder teilweise geschriebenem isoliertem Ziel, Archivänderung während der Sicherung.
- Bestehende Daten und Ausgangsprofil bleiben in jedem Fehlerfall unverändert; kein Folgen nach außen; kein halber Zielordner.
- Abstimmung mit Claude NEXUS 2 unverändert: nur Tests, keine Änderung an `core/backup.ts`, Format oder Grenzen.
- Prüfung: Build bestanden; gezielt **45/45** in 3 Dateien; `npm test` ohne Zeitlimit **72 Dateien, 729 bestanden, 3 übersprungen**, Exit 0, 76,19 s; `git diff --check` Exit 0.
- Doku: [docs/uebergaben/J11D-SKILL-BACKUP.md](../../../uebergaben/J11D-SKILL-BACKUP.md), [[2027-01-01-j11d-skill-backup]], [[CHRONIK]], [[INDEX]], [[OFFENE-PUNKTE]].

## Beta 8 · Projekt-/Profilzustände, unvollständige Sicherungen und J08 (01.01.2027)

- Neue Tests `tests/backup-profile-states.test.ts` (5 Tests):
  - Drei Projekte mit Umlauten/Leerzeichen im Pfad, Sitzungsschreibfreigabe, Rechteausnahmen, Position/Agent, zwei Notizen und projektbezogener Skill werden vollständig gesichert und wiederhergestellt; Manifest/SHA-256, DB-Daten und Seitendateien werden geprüft; Projektdateien bleiben aus der Sicherung; aktives Profil und Projektordner unverändert; Notiz nach der Sicherung nur im aktiven Profil; Projekte, Rechte, Team, Notizen und Projekt-Skill wiederhergestellt.
  - Fehlender und verschobener Projektordner: Sicherung/Wiederherstellung gelingt, Einträge und Rechte bleiben erhalten, Projektordner werden nicht kopiert oder neu angelegt, verschobener Ordner bleibt unverändert.
  - Fehlendes Manifest, fehlende Datenbank und abgeschnittenes Manifest bei vorhandenen Seitendateien: `verifyProfile`/`restoreProfile` weisen ab; bestehendes Ziel mit `bestand.txt` bleibt unverändert; aktive Datenbank und Seitendateien bleiben bytegleich.
- Bestehende Abdeckung der übrigen Backup-Punkte geprüft: `backup.test.ts` (15), `backup-exchange.test.ts` (17), `backup-skills.test.ts` (49), `backup-skills-edge.test.ts` (21), `backup-skills-robust.test.ts` (20), `backup-skills-space.test.ts` (4). Gezielt zusammen mit neuen Tests: 7 Dateien, **131/131 bestanden**.
- J08 separat: Remote-Branch `freebuff/j08-konflikte` = `1ebc57a7fdc764cc65c48dbca4fda65f37628a9c`, Code-Merge `8d9ee40a3737`, alle 10 Quelldateien direkt vorhanden (`core/git.ts` Blob `0aa9d3f29117f4ee5c41649dcc77cfe4e4a12713`, `tests/git.test.ts` Blob `b68cefa7b0fe821b9458dcaaaec846d4dc95cd58`, 46 Tests); `tests/git.test.ts` **46/46 bestanden**. J08-Übergabe auf dem J08-Branch um Beta-8-Prüfvermerk ergänzt. `main` `202e7b229778a3cb1c42a94b860448caa0e27a74` (PR #17, L05b) nennt J08 in `KOORDINATION.md` noch veraltet als fehlend; Claude 1 zur Pflege hingewiesen. Keine Vermischung mit J11d.
- Keine Änderung an `core/backup.ts`, `core/skill-library.ts`, Format, Grenzen oder Schema; nur Tests und Doku. Keine echten Nutzerprofile, keine Zugangsdaten, keine Modellaufrufe.
- Prüfung: `npm run build` bestanden; vollständiger Standardlauf `npm test` ohne Zeitlimit-Erhöhung **73 Dateien, 734 bestanden, 3 übersprungen**, Exit 0, 72,66 s; `git diff --check` Exit 0. Doku: [docs/uebergaben/J11D-SKILL-BACKUP.md](../../../uebergaben/J11D-SKILL-BACKUP.md), [[2027-01-01-j11d-skill-backup]], [[CHRONIK]], [[INDEX]], [[OFFENE-PUNKTE]].

## Grenzen

- Keine Electron-Sichtprüfung, keine echten Modellaufrufe, keine echten Nutzerprofile; keine Oberfläche visuell angesehen.
- Windows-Junctions und Windows-Dateisperren sind in der Linux-Cloud nicht prüfbar; auf Windows nachholen.
- Profile über 32 MiB Seitendaten oder über 100 Profil-Skills werden abgewiesen.
- Kein Merge nach `main`, kein Force-Push; Zwischenstände werden über die GitHub-Integration auf dem eigenen Branch gepusht.
