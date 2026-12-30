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

## Aus K11

### OP-K11-01 · Oberfläche prüfen

- **Stand:** `ui/skill-selection.tsx`/`.css`, `ui/board.tsx`, `ui/skills.tsx` bauen und typisieren; Kernabläufe sind durch `tests/skill-selection.test.ts` geprüft.
- **Offen:** Sicht- und Bedienprüfung der Vorschau, des Vorschlagsausschlusses und des Automatikschalters in Electron unter Windows/macOS; in der Linux-Cloud fehlen Electron-Systembibliotheken und DISPLAY.
- **Nächster Schritt:** Mit Testprofil in Electron prüfen: Vorschau je Schritt, Gründe, Version/Prüfsumme, Kontextbudget, Rechte, Ausschluss, Automatikschalter und Vorschau-Ungültigkeit nach Skill-Änderung.

### OP-K11-02 · Projektkontext aus J10/J12

- **Stand:** Projektbindung ist in der Engine vorhanden und getestet; das Aufgabenformular liefert noch keinen Projektkontext.
- **Offen:** Projektkennung aus J10/J12 an `skillSelectionForStep`/`selectSkillsForTask` übergeben; projektgebundene Skills werden sonst ausgeschlossen.
- **Nächster Schritt:** J10/J12 integrieren und Projektkontext im Aufgabenlauf anbinden.

### OP-K11-03 · Modellfähigkeitsliste K08/K09/K13

- **Stand:** `modelRequirements` liefert Aufgabenarten, Fähigkeiten, Anbieter, Werkzeuge, Rechte und Kontextgröße; K11 trifft keine Modellwahl.
- **Offen:** Abgleich mit der zentralen Modellfähigkeitsliste aus K08/K09/K13; automatische Modellwahl bleibt bei Codex.
- **Nächster Schritt:** Schnittstelle in K08/K09/K13 anbinden.

### OP-K11-04 · Profilsicherung

- **Stand:** Skill-Dateien, Verlauf und `skill-state.json` sind noch nicht in `core/backup.ts`.
- **Offen:** Aufnahme in Sicherung und Wiederherstellung (offen aus K10).
- **Nächster Schritt:** Mit Integrationsverantwortlichem abstimmen und umsetzen.

### OP-K11-05 · Erkennungsgrenzen

- **Stand:** Erkennung ist lexikalisch/deutschsprachig; Widersprüche nur für Sprache/Länge/Format; Duplikate über Prüfsumme/Wortüberlappung; Manipulationsmuster als Heuristik; Budget als Zeichen/4 statt Tokenizer.
- **Offen:** Semantische Widersprüche, bessere Duplikat-/Manipulationserkennung, Tokenizer-Budget und Synonym-/Verneinungserkennung sind mögliche Folgeschritte, nicht Teil von K11.
- **Nächster Schritt:** Nur bei Bedarf als Folgeaufgabe abstimmen.

### OP-K11-06 · Integration und Status

- **Stand:** Branch `freebuff/k11-skill-auswahl`, GitHub-Umsetzungscommit `40a8ec60…`, Übergabe [[K11]]; `main` und K10 unverändert.
- **Offen:** Zusammenführung durch Claude NEXUS 1; Status in `FREEBUFF.md` setzen; Konflikte mit J10/J11/J12 fachlich zusammenführen.
- **Nächster Schritt:** Integration durch Claude NEXUS 1.

## Aus J11

- J10 weiterhin nicht in `main`; J11 erst nach J10-Integration integrieren.
- Oberfläche nicht in Electron ausgeführt; `exchange-state.json` noch nicht in der Profilsicherung.
- Übergabedatei `docs/uebergaben/J11.md` am 30.12.2026 aktualisiert; offene Abnahmen und Abhängigkeiten sind dort genannt.
