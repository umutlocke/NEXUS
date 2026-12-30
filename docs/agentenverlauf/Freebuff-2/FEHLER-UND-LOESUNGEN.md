---
typ: fehler
agent: Freebuff-2
plattform: Freebuff
erstellt: 2026-12-30
aktualisiert: 2026-12-30
tags:
  - nexus
  - agentenverlauf
  - freebuff-2
  - fehler
---

# Fehler und Lösungen · Freebuff-2

## F-01 · Doppelter Schlüssel `version` in Verlaufs- und Exportdaten (K10)

- **Symptom:** TypeScript-Build meldete `TS1117` für doppelte Eigenschaft `version`.
- **Ursache:** Das Verlaufsformat nutzte `version` sowohl für das Format als auch für die Skill-Version; das Exportobjekt war ebenso betroffen.
- **Lösung:** Verlaufsformat nutzt `formatVersion: 1` und `version` für die Skill-Version; Exportobjekt eindeutig aufgebaut.
- **Künftige Prüfung:** Build und Test `verlangt Version und unveränderte Fassung und stellt frühere Versionen wieder her`.

## F-02 · Einzelne `SKILL.md` wurde als JSON-Paket erkannt (K10)

- **Symptom:** Import einer einzelnen `SKILL.md` scheiterte mit „Paket ist kein gültiges JSON“.
- **Ursache:** Der Inhalt beginnt mit der JSON-Kopfzeile `{...}` und wurde vor der Dateierkennung als JSON gelesen.
- **Lösung:** JSON wird versucht; schlägt das Parsen fehl, folgt die Kopfzeilenprüfung als `SKILL.md`.
- **Künftige Prüfung:** Test `zeigt Import als Vorschau und legt Neues deaktiviert an`.

## F-03 · `body` in der Kopfzeilenvalidierung (K10)

- **Symptom:** `buildSkillText` warf einen Zod-Fehler `Unrecognized key: "body"`.
- **Ursache:** Das vollständige Skill-Objekt wurde an die Kopfzeilenprüfung übergeben.
- **Lösung:** `canonicalMeta` trennt Kopf und Inhalt; der Inhalt wird separat geprüft und angehängt.
- **Künftige Prüfung:** Export-, Import- und Beispieltests.

## F-04 · Testannahmen zu projektbezogenen Skills (K10)

- **Symptom:** K11-Schnittstellentest erwartete Treffer für projektbezogene Skills ohne Projektkontext.
- **Ursache:** `matchSkills` schließt projektbezogene Skills ohne passenden Kontext absichtlich aus.
- **Lösung:** Tests auf die sichere Erwartung mit Projektkontext angepasst; Prüfung nicht gelockert.
- **Künftige Prüfung:** Test `filtert nach Anbieter, Rechten und Projekt und liefert feste Fassungen`.

## F-05 · Örtliche Arbeitskopie auf älterem Stand

- **Symptom:** Der vorhandene Chat-Arbeitsbaum enthielt einen älteren, nicht auf `main` basierten Stand mit J10/J11.
- **Ursache:** Frühere Chat-Sitzung; Git-Werkzeuge verweigerten pauschales Verwerfen unversionierter Dateien.
- **Lösung:** Eigener Worktree auf dem Branch `freebuff/k10-skill-editor` von `main`; nichts verworfen.
- **Künftige Prüfung:** Branch-Ausgangspunkt vor jeder Änderung mit `git rev-parse HEAD` prüfen.
