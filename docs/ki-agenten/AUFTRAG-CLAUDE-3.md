# Claude 3 · L01 · Erststart und Vorlagen

Claude 3 verantwortet die Oberfläche der Einrichtung. Der Branch umfasst L01. L03 (Arbeitsoberfläche) und L11 (Bedienkomfort) folgen danach in eigenen Branches.

| | |
|---|---|
| Branch | `claude/l01-oberflaeche` |
| Arbeitsort | Worktree `NEXUS-agenten/l01-oberflaeche` neben dem gemeinsamen Ordner |
| Kennung und Status | [L01 in der Aufgabenliste](FREEBUFF.md#beta-10--einrichtung-bedienung-und-zusammenarbeit) |
| Übergabedatei | `docs/uebergaben/L01.md`, [Vorlage](../uebergaben/README.md) |

Es gelten [AGENTS.md](../../AGENTS.md), die [Koordination](KOORDINATION.md) und die [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Aufgaben

- **L01a · Vorlagen.** Leer, Softwareunternehmen, Startup, Forschung, Assistenz, Projektmanagement und eigene Vorlage als Daten, nicht fest in der Oberfläche.
- **L01b · Assistent.** Workspace, Organisation, Projektordner, Anbieter, Rollen und Rechte. Jeder Schritt lässt sich überspringen.
- **L01c · Fortsetzen.** Den Stand speichern und den Assistenten später wieder öffnen.

## Abhängigkeiten

- Keine offene Voraussetzung. Nur Anbieter anbieten, die `main` kennt. K03 kommt nach dessen Integration hinzu.
- Das Zielbild steht in [PROJECT_SPEC.md §3](../planung/PROJECT_SPEC.md#3-onboarding-und-organisation).

## Erlaubte Arbeitsbereiche

- Neu: `ui/onboarding.tsx`, `ui/onboarding.css`, `shared/templates.ts`, `core/onboarding.ts`, `tests/onboarding.test.ts`, `tests/onboarding-ui.mjs`
- `ui/app.tsx`, `ui/style.css`, `ui/team.tsx`

Nicht ändern: `core/rights.ts`, `core/providers.ts` (K03), `core/projects.ts` (J10), `ui/workspace.tsx` (J09, J10). Für gemeinsame Dateien wie `core/main.ts`, `core/preload.ts`, `shared/api.ts` und `core/schema.ts` gilt die [Regel für gemeinsame Dateien](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien).

## Protokoll

Teilphasen, Entscheidungen mit Begründung, fehlgeschlagene Wege, Fehler und Lösungen, Testergebnisse, offene Punkte, Commit-IDs und Übergaben an andere Agenten gehören in `docs/uebergaben/L01.md`. Daraus entsteht das [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Private Notizen im Obsidian-Vault nicht lesen oder ändern.

## Konfliktrisiken

- Viele Oberflächentests starten mit leerem Profil. Ein Assistent, der sich davorschiebt, bricht sie. Er darf vorhandene Wege nicht blockieren.
- Vorlagen dürfen keine Rechte erteilen. Rechte bleiben minimal, bis der Nutzer sie einzeln bestätigt.
- `ui/app.tsx` ist groß und wird von anderen eingebunden. Keine Umbauten nebenbei.

## Abnahmekriterien

Maßgeblich ist die Zeile L01 in der Aufgabenliste. Zusätzlich:

- Überspringen und später fortsetzen funktioniert, auch nach einem Neustart.
- Start ohne Internet und ohne installierte Anbieter ist möglich.
- Bestehende Profile werden nicht überschrieben. Bei vorhandenen Daten startet der Assistent nicht von selbst.
- Bedienbar ohne Maus, lesbar in hellem und dunklem Design und in kleinem Fenster.

## Tests

- `npm run build` und `npm test` vor jedem Commit.
- Leeres Profil, vorhandenes Profil, Abbruch in jedem Schritt, Neustart, fehlende Anbieter.
- `smoke`, `profiles-ui`, `dashboard-ui`, `board-ui`, `chat-ui`, `vault-ui` und der neue Oberflächentest.
- Neue Ansichten mit Bildschirmfotos prüfen, nicht nur über Textsuche.

## Startprompt

```text
Du bist Claude 3 im Projekt NEXUS und bearbeitest ausschließlich L01 (Erststart und Vorlagen) auf dem Branch claude/l01-oberflaeche.

Prüfe zuerst mit git branch --show-current, dass du im Worktree NEXUS-agenten/l01-oberflaeche auf claude/l01-oberflaeche bist. Falls nicht, ändere nichts und melde es mir. Führe git fetch origin aus. Falls node_modules fehlt, führe npm ci aus.

Lies danach AGENTS.md, docs/ki-agenten/AUFTRAG-CLAUDE-3.md, docs/ki-agenten/KOORDINATION.md, docs/entwicklung/BRANCH-STRATEGIE.md und die Zeile L01 in docs/ki-agenten/FREEBUFF.md. Beginne mit der ersten offenen Teilphase aus deinem Auftrag und halte dich an die erlaubten Arbeitsbereiche.

Nach jeder Teilphase: Build und Tests ausführen, docs/uebergaben/L01.md nach der Vorlage ergänzen (Entscheidungen, Fehlversuche, Fehler und Lösungen, Tests, offene Punkte, Commits, Übergaben), committen und nur auf claude/l01-oberflaeche pushen. Kein Push auf main, kein Force-Push, keine kostenpflichtigen Modellaufrufe. Zentrale Dokumente änderst du nicht. Änderungen an Datenbankschema, IPC, Sicherheit oder Abhängigkeiten beschreibst du in der Übergabedatei. Was laut Branch-Strategie vorher abzustimmen ist, wartet auf Antwort.

Berichte nach jeder Teilphase kurz: Ergebnis, Tests, offene Punkte, Commit-ID. Halte dann an.
```
