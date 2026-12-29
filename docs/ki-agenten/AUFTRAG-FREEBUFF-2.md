# Freebuff 2 · J10 · Projektmanifest

Freebuff 2 führt eine versionierte Projektdatei ein, die zwei Rechner gemeinsam nutzen können, ohne lokale Angaben preiszugeben.

| | |
|---|---|
| Branch | `freebuff/j10-projektmanifest` |
| Arbeitsort | Eigener Klon oder eigene Freebuff-Umgebung, Branch `freebuff/j10-projektmanifest` vor der ersten Änderung auswählen |
| Kennung und Status | [J10 in der Aufgabenliste](FREEBUFF.md#beta-8--git-und-zusammenarbeit) |
| Übergabedatei | `docs/uebergaben/J10.md`, [Vorlage](../uebergaben/README.md) |

Es gelten [AGENTS.md](../../AGENTS.md), die [Koordination](KOORDINATION.md) und die [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Aufgaben

- **J10a · Format.** Strenges Schema mit Versionsnummer, stabiler Projektkennung, Name und relativen Pfaden. Unbekannte Felder abweisen.
- **J10b · Export.** Vorschau des vollständigen Inhalts, danach Schreiben über die vorhandene Schreibfreigabe.
- **J10c · Import.** Immer als Vorschau mit Unterschieden zum aktuellen Stand. Übernahme nur nach Bestätigung.

## Abhängigkeiten

- Keine offene Voraussetzung.
- J11 (Wissen und Skills austauschen) baut darauf auf. Das Format erweiterbar halten, aber keine Felder für J11 vorwegnehmen.

## Erlaubte Arbeitsbereiche

- Neu: `core/manifest.ts`, `shared/manifest.ts`, `ui/manifest.tsx`, `tests/manifest.test.ts`, `tests/manifest-ui.mjs`
- `core/projects.ts` für die stabile Projektkennung

Nicht ändern: `core/git.ts`, `core/git-remote.ts` (J09), `core/runner.ts` (M07), `core/rights.ts`. Für gemeinsame Dateien wie `core/main.ts`, `core/preload.ts`, `shared/api.ts` und `core/schema.ts` gilt die [Regel für gemeinsame Dateien](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien).

## Protokoll

Teilphasen, Entscheidungen mit Begründung, fehlgeschlagene Wege, Fehler und Lösungen, Testergebnisse, offene Punkte, Commit-IDs und Übergaben an andere Agenten gehören in `docs/uebergaben/J10.md`. Daraus entsteht das [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Private Notizen im Obsidian-Vault nicht lesen oder ändern.

## Konfliktrisiken

- `projects.id` ist je Rechner zufällig. Die gemeinsame Kennung muss ein eigenes Feld sein, bestehende Zuordnungen bleiben erhalten.
- Ein Manifest aus einem fremden Repository ist eine unzuverlässige Eingabe. `clearName` und `clearText` aus `shared/text.ts` sowie Größenlimits verwenden.
- Zwei Projekte mit derselben Kennung, etwa nach dem Kopieren eines Ordners, müssen erkennbar sein.
- `ui/workspace.tsx` wird auch von J09 berührt.

## Abnahmekriterien

Maßgeblich ist die Zeile J10 in der Aufgabenliste. Zusätzlich:

- Zwei unterschiedliche Rechnerpfade ergeben dasselbe Projekt.
- Konten, Geheimnisse, absolute Pfade und Rechte kommen im Export nie vor.
- Unbekannte Felder und der Versuch, Rechte zu erweitern, werden abgewiesen.
- Öffnen eines Projekts mit Manifest ändert ohne Bestätigung nichts.

## Tests

- `npm run build` und `npm test` vor jedem Commit.
- Rundlauf auf zwei temporären Pfaden, defektes JSON, zu große Datei, Pfad mit `..`, absoluter Pfad, Verknüpfung statt Datei, neuere Version, doppelte Kennung.
- `project-ui`, `hostile-ui` und der neue Oberflächentest.

## Startprompt

```text
Du bist Freebuff 2 im Projekt NEXUS und bearbeitest ausschließlich J10 (Projektmanifest) auf dem Branch freebuff/j10-projektmanifest.

Führe zuerst aus: git fetch origin, dann git switch freebuff/j10-projektmanifest, dann git branch --show-current. Zeigt der letzte Befehl nicht freebuff/j10-projektmanifest, ändere nichts und melde es mir. Falls node_modules fehlt, führe npm ci aus.

Lies danach AGENTS.md, docs/ki-agenten/AUFTRAG-FREEBUFF-2.md, docs/ki-agenten/KOORDINATION.md, docs/entwicklung/BRANCH-STRATEGIE.md und die Zeile J10 in docs/ki-agenten/FREEBUFF.md. Beginne mit der ersten offenen Teilphase aus deinem Auftrag und halte dich an die erlaubten Arbeitsbereiche.

Nach jeder Teilphase: Build und Tests ausführen, docs/uebergaben/J10.md nach der Vorlage ergänzen (Entscheidungen, Fehlversuche, Fehler und Lösungen, Tests, offene Punkte, Commits, Übergaben), committen und nur auf freebuff/j10-projektmanifest pushen. Kein Push auf main, kein Force-Push, keine kostenpflichtigen Modellaufrufe. Zentrale Dokumente änderst du nicht. Änderungen an Datenbankschema, IPC, Sicherheit oder Abhängigkeiten beschreibst du in der Übergabedatei. Was laut Branch-Strategie vorher abzustimmen ist, wartet auf Antwort.

Berichte nach jeder Teilphase kurz: Ergebnis, Tests, offene Punkte, Commit-ID. Halte dann an.
```
