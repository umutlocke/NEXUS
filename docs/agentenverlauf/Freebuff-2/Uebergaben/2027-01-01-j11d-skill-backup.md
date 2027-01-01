---
typ: uebergabe
agent: Freebuff-2
hauptchat: "[[NEXUS 1]]"
aufgabe: J11d-Skill-Backup
branch: freebuff/j11d-skill-backup
erstellt: 2027-01-01
aktualisiert: 2027-01-01
tags:
  - nexus
  - freebuff-2
  - uebergabe
  - sicherung
  - skills
  - j11d
---

# Übergabe · 01.01.2027 · J11d-Skill-Backup (Zwischenstand Teilphase 1)

## Stand

- Branch `freebuff/j11d-skill-backup` von `freebuff/j11c-backup` (`267698a09e4256bc215a453fbf6ddd3f745c6ef1`, Tree `b90d48ee…`) angelegt; Worktree `j11d-skill-backup`.
- Teilphase 1: Bestandsaufnahme, Abstimmung und Sicherungskonzept in [docs/uebergaben/J11D-SKILL-BACKUP.md](../../../uebergaben/J11D-SKILL-BACKUP.md) und [[J11D-SKILL-BACKUP]] festgehalten.
- Kein Code geändert, kein Merge nach `main`, kein Force-Push, keine Originalbranches gelöscht, keine echten Nutzerprofile verändert.

## Konzept in Kürze

- Format 2 erweitert; Format 1 bleibt lesbar. Feste Pfadliste: `exchange-state.json`, `skill-state.json`, `skills/<id>/SKILL.md`, `skill-archive/<id>/SKILL.md`, `skill-history/<id>/<zeit>-<rev>[-n].json`.
- Regeln und Grenzen: Einzelgrenzen wie `SkillLibrary` (5 MiB, 64 KiB, 8192 B, 16 KiB), höchstens 100 Profil-Skills, 20 Verlaufsdateien je Skill, 2102 Seitendateien, 32 MiB gesamt; Manifest höchstens 1 MiB.
- Prüfung vor/nach Datenbank-Backup, Abweisung von Symlinks/Junctions/Sonderdateien/Mehrfachverlinkungen, beschädigten, fehlenden, ungelisteten und Schlüssel enthaltenden Dateien; Pfadausbruch unmöglich; atomare Wiederherstellung in neuen Ordner mit `0600`/`0700`.
- Keine Skill-Ausführung, keine automatische Aktivierung, keine Rechteänderung; `secrets/` nicht kopiert; Installationskennung bleibt erhalten (offene Entscheidung nicht geändert).

## Offen

1. **Claude NEXUS 1 und 2:** Format-2-Erweiterung, Pfadregeln und Grenzen bestätigen; alte J11c-Stände lehnen erweiterte Format-2-Sicherungen als ungültiges Manifest ab.
2. **Kennungsfrage:** unverändert offen (Entscheidung „bleibt erhalten“).
3. **Umsetzung und Tests:** Teilphase 2 folgt; Build, vollständiger Standardlauf ohne Zeitlimit-Erhöhung und Wiederherstellungsmatrix werden dann ergänzt.
4. **Plattform:** Windows-Junctions/Dateisperre und Electron-Sichtprüfung bleiben offen.

## Grenzen

- Keine Modellaufrufe, keine Electron-Sichtprüfung, keine echten Nutzerprofile.
- Dieser Commit enthält nur Dokumentation.
