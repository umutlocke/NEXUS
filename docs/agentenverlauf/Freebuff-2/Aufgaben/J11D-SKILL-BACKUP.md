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

## Grenzen

- Keine Electron-Sichtprüfung, keine echten Modellaufrufe, keine echten Nutzerprofile; keine Oberfläche visuell angesehen.
- Windows-Junctions und Windows-Dateisperren sind in der Linux-Cloud nicht prüfbar; auf Windows nachholen.
- Profile über 32 MiB Seitendaten oder über 100 Profil-Skills werden abgewiesen.
- Kein Merge nach `main`, kein Force-Push; Zwischenstände werden über die GitHub-Integration auf dem eigenen Branch gepusht.
