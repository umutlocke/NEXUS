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
- Prüfungen und Verhalten: Snapshot vor/nach Datenbank-Backup mit Abbruch bei Änderung; Symlinks/Junctions/Sonderdateien/Mehrfachverlinkungen werden abgewiesen; beschädigte Dateien, ungelistete Dateien, fehlende Dateien, Pfadausbruch und Schlüsselmuster werden abgewiesen; atomare Wiederherstellung in neuen Ordner; `ENOSPC`-Test über kontrollierten Schreibfehler; Wiederherstellung führt nichts aus und ändert keine Rechte.
- Offene Entscheidung zur Installationskennung auf einem zweiten Rechner bleibt unverändert (Kennung bleibt erhalten; keine eigenmächtige Änderung).
- Dokumente: [docs/uebergaben/J11D-SKILL-BACKUP.md](../../../uebergaben/J11D-SKILL-BACKUP.md), [[2027-01-01-j11d-skill-backup]], [[INDEX]], [[CHRONIK]], [[OFFENE-PUNKTE]].

## Teilphase 2 · Umsetzung und Tests

Folgt: `core/backup.ts`, Exporte in `core/skill-library.ts` für gemeinsame Schema-Prüfung, `tests/backup-skills.test.ts`, `tests/backup-skills-space.test.ts`, Build, vollständiger Standardlauf `npm test` ohne Zeitlimit-Erhöhung, Matrix und Übergabe.

## Grenzen

- Keine Electron-Sichtprüfung, keine echten Modellaufrufe, keine echten Nutzerprofile.
- Windows-Junctions und Windows-Dateisperren sind in der Linux-Cloud nicht prüfbar.
- Kein Merge nach `main`, kein Force-Push; Zwischenstände werden über die GitHub-Integration auf dem eigenen Branch gepusht.
