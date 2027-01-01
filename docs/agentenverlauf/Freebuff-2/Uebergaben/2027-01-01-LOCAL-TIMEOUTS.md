---
typ: uebergabe
titel: "Agentenverlauf Freebuff NEXUS 2 · LOCAL-TIMEOUTS Zeitlimits lokale Modelle"
von: Freebuff NEXUS 2
an: Integrationsverantwortlicher und nachfolgende Agenten
datum: 2027-01-01
status: abgeschlossen
kennung: LOCAL-TIMEOUTS
branch: freebuff/local-model-timeouts
basis_commit: 6ef8df2984c9831c04b130f779a2e6e998a07d55
erstellt: 2027-01-01
aktualisiert: 2027-01-01
quellen:
  - "Benutzerauftrag LOCAL-TIMEOUTS vom 01.01.2027"
  - "docs/uebergaben/LOCAL-TIMEOUTS.md"
tags:
  - nexus
  - agentenverlauf
  - freebuff-nexus-2
  - local-timeouts
  - zeitlimits
---

# Agentenverlauf Freebuff NEXUS 2 · LOCAL-TIMEOUTS

**Status:** abgeschlossen – alle Teilphasen auf `freebuff/local-model-timeouts`; Basis `main` (`6ef8df2`). Zentrale Übergabe: [docs/uebergaben/LOCAL-TIMEOUTS.md](../../../uebergaben/LOCAL-TIMEOUTS.md).

## Auftrag und Abgrenzung

- Eigener Branch `freebuff/local-model-timeouts` von `origin/main` (`6ef8df2`) in separatem Worktree `worktrees/local-model-timeouts`.
- Änderungen beschränkt auf `core/local.ts`, `core/local-timeouts.ts` und zugehörige Tests; keine UI, kein Schema, kein `core/main.ts`, keine anderen Anbieter, keine neuen Abhängigkeiten.
- Keine echten Modellaufrufe; Tests nutzen ausschließlich lokale Simulationsserver (teils echtes Loopback-HTTP auf freiem Port) und kontrollierte Zeit.
- Kein Merge nach `main`, kein Force-Push. Zwischenstände wurden auf dem eigenen Branch gesichert.

## Ausgangsanalyse

- `core/local.ts` brach jeden lokalen Aufruf nach 180 s gesamt ab (`AbortSignal.timeout(180000)`), unabhängig vom Fortschritt.
- `discover` nutzt 6 s, `Providers.probe` zusätzlich 6 s; die Warteschlange begrenzt Aufträge auf 60–3600 s (Standard 3600 s) mit eigenem Abbruchgrund `zeit`.
- Ollama (NDJSON) und LM Studio (SSE) senden beim Kaltstart teils erst nach dem Modellladen Header. Ein kurzes Verbindungslimit würde große Modelle früher abbrechen als bisher.

## Teilphase 1

- **Umgesetzt:** `core/local-timeouts.ts` mit zentralen Standardwerten, Grenzen, Umgebungsvariablen, `resolveLocalTimeouts`, unterscheidbaren `LocalTimeoutError`-Phasen und `LocalTimeoutWatchdog`.
- **Standardwerte:** Modellkatalog 6 s; Verbindungsaufbau 180 s; erste inhaltliche Antwort 180 s; Inaktivität 90 s; Gesamtlaufzeit 1800 s.
- **Konfiguration:** `NEXUS_LOCAL_DISCOVERY_TIMEOUT_MS`, `NEXUS_LOCAL_CONNECT_TIMEOUT_MS`, `NEXUS_LOCAL_FIRST_CONTENT_TIMEOUT_MS`, `NEXUS_LOCAL_IDLE_TIMEOUT_MS`, `NEXUS_LOCAL_TOTAL_TIMEOUT_MS`; ungültige oder außerhalb der Grenzen liegende Werte fallen auf den Standard zurück.
- **Tests:** `tests/local-timeouts.test.ts` mit 7 Tests für Konfiguration, Grenzen, Phasen, Aufräumen und Abbruchgründe.
- **Prüfung:** fokussierte Tests grün; `npm run build` grün; `npx tsc -p tsconfig.json --noEmit` grün; vollständige Suite 61 Dateien, 535 bestanden, 1 übersprungen, 0 fehlgeschlagen (33,9 s).
- **Dokumentation:** `docs/uebergaben/LOCAL-TIMEOUTS.md` und diese Notiz.
- **Commits:** `40e320c` (Modul und Unit-Tests), `1ce2f08` (Dokumentation).

## Teilphase 2

- **Umgesetzt:** `core/local.ts` nutzt `LocalTimeoutWatchdog`. Startphase für Modellkatalog und Chat-Header, danach Wartezeit auf erste nicht-leere Antwort, danach Inaktivitätszähler (nur nicht-leerer Text setzt ihn zurück), durchgehende Gesamtlaufzeit. Eigener 6-s-Timer für `discover` über `LocalTimeoutConfig`.
- **Fortschritt:** SSE-Kommentare, leere Deltas, Rollen-/Nutzungsereignisse, leere Ollama-Zeilen, reine Leerzeichen und `thinking`-Daten setzen den Inaktivitätszähler nicht zurück; Leerzeichen bleiben in der Ausgabe erhalten.
- **Fehler:** unterscheidbare Meldungen für Modellkatalog, Verbindungsaufbau, erste inhaltliche Antwort, Inaktivität, Gesamtlaufzeit, manuellen Abbruch, Notstopp, Auftragslimit, Verbindungsfehler, Abbruch während der Antwort, vorzeitiges Ende und ungültige JSON-Daten.
- **Aufräumen:** `watchdog.dispose()`, `reader.cancel()`, `reader.releaseLock()`; `api` sendet `Connection: close`; `discover` räumt seinen Timer auf.
- **Verträglichkeit:** Öffentliche Signaturen bleiben erhalten; optionaler letzter Parameter `timeouts` für Aufrufer/Tests. Keine Änderung an `core/providers.ts`, `core/queue.ts`, `core/chat.ts`, `core/harness.ts`, `core/main.ts`, UI, Schema oder Abhängigkeiten.
- **Tests:** `tests/local-phases.test.ts` (damals 10 Tests) mit simuliertem Server und `vi.useFakeTimers()`; `tests/local-socket.test.ts` mit 2 Tests gegen echten lokalen `node:http`-Server (freier Port).
- **Prüfung:** `tests/local.test.ts` 5 bestehende Tests grün; `npm run build` grün; `npx tsc -p tsconfig.json --noEmit` grün; vollständige Suite 63 Dateien, 547 bestanden, 1 übersprungen, 0 fehlgeschlagen (60,5 s).
- **Commits:** `1f96fce`, `23d70b2`, `fa03439`.

## Teilphase 3

- **Randfall:** Der Response-Reader wird nun unmittelbar nach den Antwortheadern und vor `connected()`/`throwIfStopped()` erzeugt. Ein Abbruch direkt nach den Headern storniert und entsperrt den Stream trotzdem. Neuer Test in `tests/local-phases.test.ts`.
- **Formatierung:** Prettier auf alle fünf neuen/geänderten Code- und Testdateien angewendet; `npx prettier --check` grün, `git diff --check` sauber.
- **Tests:** `tests/local-phases.test.ts` jetzt 11 Tests; zusammen mit `tests/local-timeouts.test.ts` (7), `tests/local-socket.test.ts` (2) und `tests/local.test.ts` (5) 25 lokale Tests bestanden.
- **Abschlussprüfung:** `npm run build` grün; `npx tsc -p tsconfig.json --noEmit` grün; `node --test tests/ram-checks.mjs` 12 Tests grün; vollständige Suite 63 Dateien, **548 bestanden, 1 übersprungen, 0 fehlgeschlagen** (549 gesamt), 62,0 s auf Linux. Neu gegenüber `main`: 20 Tests in 3 Dateien.
- **Commits:** `07ece85` (Streamfreigabe, Formatierung `core/`), `ea522e7` (Formatierung zweier Testdateien), `c937094` (Randfalltest/Formatierung Phasentests), `8786786` (Abschlussdokumentation `LOCAL-TIMEOUTS.md`), anschließend Obsidian-Commit auf demselben Branch.
- **Grenzen:** Keine echten Modellaufrufe; Windows, macOS, Electron-Oberfläche und Kaltstart großer Modelle nicht geprüft. Andere Anbieter und Warteschlange unverändert.

## Übergaben

- **Integrationsverantwortlicher:** Branch `freebuff/local-model-timeouts` ist bereit zur Integration; Pull Request öffnen und die Umgebungsvariablen in der Betriebsdokumentation ergänzen.
- **Claude NEXUS 3 (Benchmark):** Standardwerte/Grenzen stehen in `core/local-timeouts.ts`; Laufzeitwerte über die fünf `NEXUS_LOCAL_*_TIMEOUT_MS`-Variablen konfigurierbar.
- **M07/M08:** Warteschlange, Auftragslimit und Abbruchgrund `zeit` sind unverändert.
