# Projektübersicht

Sechs KI-Agenten arbeiten parallel. Die [Koordination](ki-agenten/KOORDINATION.md) nennt Zuständigkeiten und Aufträge, die [Branch-Strategie](entwicklung/BRANCH-STRATEGIE.md) den Ablauf mit Git, die [Aufgabenliste](ki-agenten/FREEBUFF.md) den Status.

Unter [deploy/team](../deploy/team/README.md) liegen Paketbau, Installationsanleitung und die lokalen Linux-Prüfungen für den Teamserver.

[Teambereich](entwicklung/TEAMBEREICH.md) beschreibt die Einrichtung, Nutzung und Grenzen des separaten Teamservers.

Unter [Workbench](entwicklung/WORKBENCH.md) stehen Bedienung und Abnahme der Ergebnisbibliothek. [Speicherverbrauch](entwicklung/RAM.md) beschreibt die Messungen und ihre Grenzen.

NEXUS ist eine lokale Desktop-App für die Zusammenarbeit mehrerer KI-Agenten. Einstieg und Bedienung stehen in der [README](../README.md), die Regeln für die Mitarbeit in [AGENTS.md](../AGENTS.md).

## Verzeichnisse

| Pfad | Inhalt |
|---|---|
| `core/` | Hauptprozess von Electron: Fenster und IPC (`main.ts`, `preload.ts`), Anbieter, Aufträge, Chats, Projekte, Git, Rechte und SQLite |
| `shared/` | Typen, Schemas und Regeln, die Hauptprozess und Oberfläche gemeinsam nutzen |
| `ui/` | Oberfläche mit React, je Ansicht eine TSX- und meist eine CSS-Datei |
| `skills/` | Gemeinsame Anleitungen, je Skill ein Ordner mit `SKILL.md`. Sie werden mit der App ausgeliefert. |
| `tests/` | Vitest-Tests (`*.test.ts`), Oberflächentests (`*-ui.mjs`), Paket- und Upgrade-Tests |
| `tests/fixtures/` | Künstliche Testdaten |
| `assets/` | Bilder. Derzeit `screenshots/`, Icons und weitere Bilder bei Bedarf in `icons/` und `images/` |
| `docs/` | Dokumentation, siehe unten |
| `.github/` | Paketprüfung für Windows und macOS, Vorlage für Fehlerberichte |

Nur lokal vorhanden und nicht versioniert sind `node_modules/`, `dist/` (Build) und `release/` (Installationspakete).

## Dateien im Hauptverzeichnis

| Datei | Zweck |
|---|---|
| [README.md](../README.md) | Installation und Bedienung |
| [AGENTS.md](../AGENTS.md) | Verbindliche Regeln für alle Beteiligten |
| [CLAUDE.md](../CLAUDE.md) | Verweist Claude Code auf AGENTS.md |
| [CHANGELOG.md](../CHANGELOG.md) | Sichtbare Änderungen |
| [SECURITY.md](../SECURITY.md) | Sicherheitsgrenzen und IPC-Regeln |
| [NEXUS.cmd](../NEXUS.cmd) | Start unter Windows |
| `package.json`, `electron-builder.yml`, `tsconfig.json`, `index.html` | Abhängigkeiten, Paketbau, TypeScript und Einstieg der Oberfläche |

## Dokumentation

| Ordner | Dokumente |
|---|---|
| `planung/` | [Zielbild](planung/PROJECT_SPEC.md), [Entwicklungsplan](planung/ROADMAP.md), [Umstrukturierung](planung/UMSTRUKTURIERUNG.md) |
| `entwicklung/` | [Architektur](entwicklung/ARCHITECTURE.md), [Umsetzungsprotokoll](entwicklung/UMSETZUNG.md), [Übergabe](entwicklung/HANDOVER.md), [Branch-Strategie](entwicklung/BRANCH-STRATEGIE.md), [Projektgedächtnis](entwicklung/PROJEKTGEDAECHTNIS.md) |
| `beta/` | [Gemeinsamer Betatest](beta/BETA.md), [Beta 5](beta/BETA5.md), [Beta 6](beta/BETA6.md), [Beta 7 und bisherige Teile von Beta 8](beta/BETA7.md) |
| `reviews/` | [Bereitschaft der Beta 8](reviews/BETA8-BEREITSCHAFT.md), [Offene Punkte zu Beta 8](reviews/BETA8-OFFENE-PUNKTE.md), [Freigabematrix](reviews/FREIGABEMATRIX.md), [Stabilität und Belastung](reviews/M08-STABILITAET.md), [Integration vom 29.12.2026](reviews/INTEGRATION-2026-12-29.md), [zweite Integration](reviews/INTEGRATION-2026-12-30.md) |
| `ki-agenten/` | [Gemeinsame Aufgabenliste](ki-agenten/FREEBUFF.md), [Koordination](ki-agenten/KOORDINATION.md) mit allen Aufträgen |
| `agentenverlauf/` | Bereinigte Arbeitsverläufe: [Claude 1](agentenverlauf/Claude-1/INDEX.md), [Freebuff 1](agentenverlauf/Freebuff-1/INDEX.md) |
| `uebergaben/` | Je Kennung eine [Übergabedatei](uebergaben/README.md) des zuständigen Agenten |

## Ablageregeln

- Neue Dokumente in den passenden Ordner unter `docs/` legen und hier verlinken. Neue Anleitungen heißen `docs/beta/BETA<Nummer>.md`, neue Reviews `docs/reviews/BETA<Nummer>-<Thema>.md`.
- Jedes Thema hat genau ein Dokument. Andere Stellen verlinken darauf.
- Bilder gehören nach `assets/`, Testdaten nach `tests/fixtures/`.
- Versionierte Dateien mit `git mv` verschieben und anschließend alle relativen Links prüfen.
