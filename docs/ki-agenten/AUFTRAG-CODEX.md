# Codex · K03 · OpenAI-API-Anbindung

Codex baut einen eigenen Adapter für die OpenAI-API, getrennt vom bestehenden Abo-Zugang der Codex-CLI. Die übrige K-Reihe bleibt ebenfalls bei Codex, wird aber erst nach der Integration von K03 in neuen Branches begonnen.

| | |
|---|---|
| Branch | `codex/k03-api` |
| Arbeitsort | Worktree `NEXUS-agenten/k03-api` neben dem gemeinsamen Ordner |
| Kennung und Status | [K03 in der Aufgabenliste](FREEBUFF.md#beta-9--anbieter-skills-und-kosten) |
| Übergabedatei | `docs/uebergaben/K03.md`, [Vorlage](../uebergaben/README.md) |

Es gelten [AGENTS.md](../../AGENTS.md), die [Koordination](KOORDINATION.md) und die [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md).

## Aufgaben

- **K03a · Adapter.** Aktuelle offizielle API-Dokumentation prüfen. Anfrage, Streaming, Abbruch, Zeitlimit und Verbrauchsdaten in `core/openai.ts` umsetzen und in `Providers` einbinden.
- **K03b · Aktivierung.** Der API-Zugang bleibt aus, bis der Nutzer ihn ausdrücklich einschaltet. Der Hinweis nennt Anbieter, Abrechnung und welche Daten gesendet werden. Heute steht `connections.api.enabled` fest auf `false`.
- **K03c · Modellwahl und Anzeige.** Modelle auswählen, API und Abo in Profilen, Verbindungen und Verbrauch klar unterscheiden.

## Abhängigkeiten

- M04 und K02 sind in `main`. Der Schlüssel ist nur über `secrets.use('openai', …)` erreichbar. Den gesamten Abruf samt Datenstrom innerhalb von `use` ausführen. Einzelheiten im Eintrag M04a in [HANDOVER.md](../entwicklung/HANDOVER.md).
- M07 baut auf `Providers.invoke` auf. Dessen Signatur nicht ändern.

## Erlaubte Arbeitsbereiche

- Neu: `core/openai.ts`, `tests/openai.test.ts`, `tests/openai-ui.mjs`
- `core/providers.ts`, `shared/capabilities.ts`, `shared/models.ts`, `shared/routing.ts`
- `ui/connections.tsx`, `ui/keys.tsx`, Modellauswahl in den Profilen

Nicht ändern: `core/runner.ts`, `core/chat.ts`, `core/harness.ts`, `core/usage.ts` (M07). Für gemeinsame Dateien wie `core/main.ts`, `core/preload.ts`, `shared/api.ts` und `core/schema.ts` gilt die [Regel für gemeinsame Dateien](../entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien).

## Protokoll

Teilphasen, Entscheidungen mit Begründung, fehlgeschlagene Wege, Fehler und Lösungen, Testergebnisse, offene Punkte, Commit-IDs und Übergaben an andere Agenten gehören in `docs/uebergaben/K03.md`. Daraus entsteht das [Projektgedächtnis](../entwicklung/PROJEKTGEDAECHTNIS.md). Private Notizen im Obsidian-Vault nicht lesen oder ändern.

## Konfliktrisiken

- `Provider` in `shared/api.ts` wird an vielen Stellen vollständig aufgezählt, auch in `lock()` in `core/main.ts`. Ein neuer Wert muss überall ankommen, auch in alten Profilen und beim Profilaustausch.
- Kostenlimits: `reportsUsd` darf nur dann `true` liefern, wenn Kosten verlässlich sind. Unbekannte Kosten pausieren bei gesetztem Limit.
- Obsidian-Notizen gehen nur an lokale Modelle. Der neue Anbieter darf in `local()` nicht als lokal gelten. `tests/vault.test.ts` um den API-Zugang erweitern.
- `fetch` läuft nicht über `processes.spawn`. Der Notstopp muss trotzdem greifen: `processes.guard()` vor dem Aufruf und Abbruch über das Signal.

## Abnahmekriterien

Maßgeblich ist die Zeile K03 in der Aufgabenliste. Zusätzlich:

- Kein stiller Wechsel zwischen Abo und API, in keine Richtung.
- Der Schlüssel erscheint nie in Oberfläche, Fehlermeldung, Protokoll, Export oder Umgebungsvariable.
- Weiterleitungen werden abgelehnt, das Ziel ist fest.
- Abbruch und Notstopp beenden die Verbindung. Ein Aufruf mit unklarem Ausgang wird nicht automatisch wiederholt.

## Tests

- `npm run build` und `npm test` vor jedem Commit.
- Lokaler Testserver statt echter API: Erfolg, ungültiger Schlüssel, Kontingent, Abbruch, Zeitlimit, abgebrochener Datenstrom, Weiterleitung.
- `capabilities-ui`, `secrets-ui`, `profiles-ui`, `usage-ui`, `emergency-ui` und der neue Oberflächentest.
- Kein Aufruf der echten API. Eine Live-Prüfung braucht eine eigene Freigabe mit Kostenrahmen.

## Startprompt

```text
Du bist Codex im Projekt NEXUS und bearbeitest ausschließlich K03 (OpenAI-API-Anbindung) auf dem Branch codex/k03-api.

Prüfe zuerst mit git branch --show-current, dass du im Worktree NEXUS-agenten/k03-api auf codex/k03-api bist. Falls nicht, ändere nichts und melde es mir. Führe git fetch origin aus. Falls node_modules fehlt, führe npm ci aus.

Lies danach AGENTS.md, docs/ki-agenten/AUFTRAG-CODEX.md, docs/ki-agenten/KOORDINATION.md, docs/entwicklung/BRANCH-STRATEGIE.md und die Zeile K03 in docs/ki-agenten/FREEBUFF.md. Beginne mit der ersten offenen Teilphase aus deinem Auftrag und halte dich an die erlaubten Arbeitsbereiche.

Nach jeder Teilphase: Build und Tests ausführen, docs/uebergaben/K03.md nach der Vorlage ergänzen (Entscheidungen, Fehlversuche, Fehler und Lösungen, Tests, offene Punkte, Commits, Übergaben), committen und nur auf codex/k03-api pushen. Kein Push auf main, kein Force-Push, keine kostenpflichtigen Modellaufrufe. Zentrale Dokumente änderst du nicht. Änderungen an Datenbankschema, IPC, Sicherheit oder Abhängigkeiten beschreibst du in der Übergabedatei. Was laut Branch-Strategie vorher abzustimmen ist, wartet auf Antwort.

Berichte nach jeder Teilphase kurz: Ergebnis, Tests, offene Punkte, Commit-ID. Halte dann an.
```
