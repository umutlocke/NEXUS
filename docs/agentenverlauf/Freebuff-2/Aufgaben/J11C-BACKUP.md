---
typ: aufgabe
agent: Freebuff-2
plattform: Freebuff
hauptchat: "[[NEXUS 1]]"
aufgabe: J11c-Backup
branch: freebuff/j11c-backup
basis_commit: "74a51f6d1aa3"
erstellt: 2027-01-01
aktualisiert: 2027-01-01
tags:
  - nexus
  - freebuff-2
  - sicherung
  - austausch
  - j11c
---

# J11c-Backup

Vollständige Sicherung und Wiederherstellung von `exchange-state.json` auf eigenem Branch `freebuff/j11c-backup`. Grundlage sind `main` `74a51f6…`, `freebuff/j11b-recovery` `cbfe81c…` und `claude/beta-upgrade-abnahme` `728e667…`. Die Abstimmung aus `docs/uebergaben/BETA-UPGRADE.md` ist umgesetzt.

## Ergebnis in Kürze

- Sicherungsmanifest Format 2 mit fester Dateiliste (`name`, `bytes`, `sha256`); Format 1 bleibt lesbar. Erlaubter Name nur `exchange-state.json`.
- `saveProfile` und `backupBeforeUpgrade` sichern die Datei mit (`0600`, Prüfsumme). Fehlt sie, bleibt die Liste leer.
- `verifyProfile` und `restoreProfile` prüfen Größe, SHA-256, reguläre Einzeldatei, Schema (`decodeExchangeState` aus `core/exchange-state.ts`) und Schlüsselmuster vor dem Schreiben. Nicht aufgeführte Dateien in Format 2 werden abgewiesen; die Wiederherstellung ist atomar.
- Konsistenz: Vergleich der Austauschdatei vor und nach dem Datenbank-Backup; Abbruch bei Änderung. Aktives Profil bleibt unberührt.
- Herkunft, importierte Wissenseinträge und Skill-Versionen bleiben erhalten; Zugangsdaten gelangen nicht in Sicherung oder Austauschdatei.
- Regressionstests in `tests/backup-exchange.test.ts` (17 Tests, Wiederherstellungsmatrix) und angepasster Format-Test in `tests/backup.test.ts`.
- Vollständiger Standardlauf `npm test` ohne `--testTimeout`: **68 Dateien, 635 bestanden, 3 übersprungen**, Exit 0. Build bestanden.

## Dokumente

- Zentrale Übergabe: [docs/uebergaben/J11C-BACKUP.md](../../../uebergaben/J11C-BACKUP.md)
- Übergabe dieses Schritts: [[2027-01-01-j11c-backup]]
- Verlauf: [[INDEX]], [[CHRONIK]], [[OFFENE-PUNKTE]], [[FEHLER-UND-LOESUNGEN]]
- Abstimmung: [BETA-UPGRADE.md](../../../uebergaben/BETA-UPGRADE.md#abstimmung-mit-j11--exchange-statejson), [J11B-RECOVERY.md](../../../uebergaben/J11B-RECOVERY.md)

## Entscheidungen

- **Format 2** statt optionalem Feld in Format 1: ältere NEXUS-Versionen lehnen das neue Format ausdrücklich ab, statt eine Datei still zu übergehen.
- **Fehlende Datei erlaubt**, weil sie erst beim ersten Austausch entsteht.
- **Beschädigte oder gesperrte Datei** führt zum Abbruch der Sicherung statt zu einer still unvollständigen Sicherung.
- **Konsistenz** über Snapshot-Vergleich vor/nach dem SQLite-Backup; `Exchange.importApply` schreibt synchron, daher genügt der Vergleich. `core/main.ts` bleibt unverändert.
- **Installationskennung** bleibt beim Wiederherstellen erhalten: Wiederherstellung ist eine Kopie desselben Profils; Herkunft und Duplikaterkennung bleiben gültig. Neue Kennung nur für ein neues Profil.
- **Schlüsselprüfung** mit `safeExport` auf der Austauschdatei zusätzlich zur getrennten Speicherung in `secrets/`.

## Grenzen

- Skill-Dateien (K10/K11: `skill-state.json`, `skills/`, `skill-archive/`, `skill-history/`) sind nicht Teil dieses Schritts.
- Keine Electron-Sichtprüfung, keine echten Modellaufrufe, keine echten Nutzerprofile.
- Die Sperr- und Symlinktests laufen plattformabhängig (Linux); Windows-Dateisperre nicht geprüft.
- Eine vollständig neu versiegelte Sicherung (Datenbank und Manifest neu berechnet) ist ohne Signatur nicht von einer gültigen Sicherung unterscheidbar.
