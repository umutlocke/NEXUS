---
typ: entscheidungen
agent: Freebuff-2
plattform: Freebuff
erstellt: 2026-12-30
aktualisiert: 2026-12-30
tags:
  - nexus
  - agentenverlauf
  - freebuff-2
  - entscheidungen
---

# Entscheidungen · Freebuff-2

## D-01 · J11 von vollständigem J10-Stand statt von `main`

- **Anlass:** J10 war nicht in `main`; J11 braucht die stabile Projektkennung.
- **Wahl:** J11-Arbeitsbranch basiert auf dem vollständigen J10-Stand; Abhängigkeit in der Übergabe dokumentiert.
- **Begründung:** J11 blieb ohne Schemaänderung und ohne Eingriff in J10-Dateien.
- **Beleg:** [[K10]]-Umfeld, `docs/uebergaben/J11.md`.

## D-02 · K10 auf aktuellem `main` (`b00cfc5…`)

- **Anlass:** Neuzuweisung K10 nach J11; `main` enthielt inzwischen J09 (PR #5), aber nicht J10/J11.
- **Wahl:** Neuer Branch `freebuff/k10-skill-editor` direkt von `main`; keine Übernahme von J10/J11-Code.
- **Begründung:** Vorgabe des Auftrags; J10 bleibt als Abhängigkeit dokumentiert. J11-Kompatibilität wird über dasselbe Paketformat und dieselbe Prüfsummenformel hergestellt.
- **Verworfen:** J10/J11 in den K10-Branch mischen.

## D-03 · Eigene Skills im Profilordner, keine Schemaänderung

- **Anlass:** „Benutzerdefinierte Skills getrennt von installierten Programmdateien speichern“; `main` hat Schema 7 und viele parallele Branches.
- **Wahl:** `skills/` (eigene), `skill-archive/`, `skill-history/`, `skill-state.json` im Profilordner; `core/schema.ts` unverändert.
- **Begründung:** Paketdateien bleiben unverändert (auch read-only in der Paketierung); keine Migration, keine Schemakollision. Offen: Aufnahme in `core/backup.ts`.
- **Verworfen:** Skills in SQLite-Tabellen oder im Programmordner.

## D-04 · Kopfzeile additiv erweitern

- **Anlass:** Kategorien, Zweck, Umfang und Kompatibilität werden gebraucht; alte Dateien müssen gültig bleiben.
- **Wahl:** Optionale Felder `category`, `purpose`, `scope`, `project`, `compatibility` im bestehenden JSON-Kopf; weiterhin strenges Schema ohne unbekannte Felder.
- **Begründung:** Format `skills/<id>/SKILL.md` bleibt erhalten; bestehende Skills bleiben lesbar.
- **Verworfen:** Neue Dateiform oder separate Metadatendatei je Skill.

## D-05 · Import immer deaktiviert und als Daten

- **Anlass:** K10e und M06 verlangen, importierte Anweisungen als Daten zu behandeln und unbekannte Skills nicht automatisch zu aktivieren.
- **Wahl:** J11-Paket `nexus-exchange` v1 wird streng geprüft; neue und übernommene Skills werden deaktiviert angelegt. Projektgebundene Pakete werden ohne J10 abgewiesen.
- **Begründung:** Keine automatische Ausführung, keine automatische Aktivierung, keine ungeprüfte Projektbindung.
- **Verworfen:** Automatische Aktivierung oder stilles Überschreiben.

## D-06 · K11-Schnittstelle als reine Funktionen

- **Anlass:** Automatische Skill-Auswahl bleibt bei Codex/K11; K10 soll sie vorbereiten.
- **Wahl:** `skillCompatible`/`matchSkills`/`SkillContext`/`SkillMatch` in `shared/skills.ts`; `selectSkills` um optionalen Kontext erweitert; feste Version und Prüfsumme in Treffern.
- **Begründung:** K11 kann Anbieter, Rechte, Projekt und Schlüsselwörter berücksichtigen, ohne K10-Logik zu duplizieren; Änderungen invalidieren Vorschauen über `revision`.
- **Verworfen:** Eigene automatische Auswahl in K10.

## D-07 · K11 auf `main` mit K10-Stand

- **Anlass:** K11 setzt auf K10 auf; `main` enthielt K10 noch nicht, inzwischen aber K04 (`38862a0f…`).
- **Wahl:** Branch `freebuff/k11-skill-auswahl` von `main`; K10 (`6696f97e…`) per Merge `2e62ae8` übernommen; keine Änderungen an `main`, kein Force-Push.
- **Begründung:** Kompatibel mit aktuellem `main` und vollständig auf K10 aufbauend; Integration durch Claude NEXUS 1.
- **Verworfen:** K10 in `main` schreiben; K11 ohne K10 aufsetzen.

## D-08 · Lokale, regelbasierte Auswahl und getrennte Modellbedarfsschnittstelle

- **Anlass:** Auswahl soll lokal, nachvollziehbar und ohne zusätzliche Modellaufrufe laufen; Modellwahl bleibt bei Codex (K08/K09/K13).
- **Wahl:** Reine Funktionen in `shared/skill-selection.ts`; Bewertung nur aus Metadaten, Body nur auf Manipulationsmuster; `modelRequirements` als Schnittstelle ohne eigene Modell- oder Stufenwahl; Vorschau an `id`/`version`/`revision` gebunden.
- **Begründung:** Deterministisch, offline testbar, keine Rechte aus Skill-Texten, keine veralteten Modellaufrufe.
- **Verworfen:** LLM-/Embedding-Auswahl; Body als Bewertungstext; eigene Modellsteuerung in K11. Details: [[K11]].
