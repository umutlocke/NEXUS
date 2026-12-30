---
typ: offene-punkte
agent: Freebuff-2
plattform: Freebuff
erstellt: 2026-12-30
aktualisiert: 2026-12-30
tags:
  - nexus
  - agentenverlauf
  - freebuff-2
  - offene-punkte
---

# Offene Punkte · Freebuff-2

Der verbindliche Status steht in [FREEBUFF.md](../../ki-agenten/FREEBUFF.md).

## Aus K10

### OP-K10-01 · Oberfläche prüfen

- **Stand:** `ui/skill-library.tsx` und `ui/skills.tsx` bauen und typisieren; alle Kernabläufe sind durch `tests/skill-library.test.ts` geprüft.
- **Offen:** Sichtprüfung und Bedienprüfung in Electron unter Windows/macOS; in der Linux-Cloud fehlen Electron-Systembibliotheken und DISPLAY. Es gibt keinen `tests/skill-library-ui.mjs`.
- **Nächster Schritt:** Nach der Integration mit Testprofil in Electron prüfen: Bibliothek, Filter, Editor, Vorschau, Diff, Verlauf, Status, Archiv, Export/Download, Importvorschau und Konfliktentscheidung.

### OP-K10-02 · Abhängigkeit von J10

- **Stand:** `main` (`b00cfc5…`) enthält J10 nicht. Projektbezogene Skills sind über `scope`/`project` und `matchSkills` vorbereitet; projektgebundene J11-Pakete werden abgewiesen.
- **Offen:** Stabile Projektkennung aus dem J10-Manifest für Projektbindung nutzen; danach Projektprüfung für Importe und Aufgabenkontext (J12) anbinden.
- **Nächster Schritt:** J10 integrieren; `skill.project` mit stabiler Kennung füllen und Paket-Projektbindung mit Manifest vergleichen.

### OP-K10-03 · Profilsicherung

- **Stand:** `core/backup.ts` sichert nur `nexus.sqlite`.
- **Offen:** Eigene Skills, Archiv, Verlauf und `skill-state.json` in die Profilsicherung und Wiederherstellung aufnehmen; mit Integrationsverantwortlichem abstimmen.

### OP-K10-04 · J11-Überschneidung bereinigen

- **Stand:** K10 definiert das J11-Paketschema (`nexus-exchange` v1) lokal, weil J11 nicht in `main` ist; Prüfsumme und Format sind kompatibel getestet.
- **Offen:** Nach J11-Integration gemeinsame Schema-/Prüfsummenfunktion verwenden und doppelte Definition entfernen.

### OP-K10-05 · Integration und Status

- **Stand:** Branch `freebuff/k10-skill-editor`, Übergabe [[K10]]. Kein Push auf `main`, kein Force-Push.
- **Offen:** Zusammenführung durch Claude NEXUS 1; Konflikte mit J11/J12 in `core/main.ts`, `core/preload.ts`, `shared/api.ts`, `ui/skills.tsx` fachlich zusammenführen; Status in `FREEBUFF.md` setzen.

## Aus J11

- J10 weiterhin nicht in `main`; J11 erst nach J10-Integration integrieren.
- Oberfläche nicht in Electron ausgeführt; `exchange-state.json` noch nicht in der Profilsicherung.
- Übergabedatei `docs/uebergaben/J11.md` am 30.12.2026 aktualisiert; offene Abnahmen und Abhängigkeiten sind dort genannt.
