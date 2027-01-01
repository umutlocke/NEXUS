---
typ: uebergabe
titel: "Agentenverlauf Freebuff NEXUS 2 · LOCAL-TIMEOUTS Zeitlimits lokale Modelle"
von: Freebuff NEXUS 2
an: Integrationsverantwortlicher und nachfolgende Agenten
datum: 2027-01-01
status: in Arbeit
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

**Status:** in Arbeit – Teilphase 1 auf `freebuff/local-model-timeouts`; Basis `main` (`6ef8df2`). Zentrale Übergabe: [docs/uebergaben/LOCAL-TIMEOUTS.md](../../../uebergaben/LOCAL-TIMEOUTS.md).

## Auftrag und Abgrenzung

- Eigener Branch `freebuff/local-model-timeouts` von `origin/main` (`6ef8df2`) in separatem Worktree `worktrees/local-model-timeouts`.
- Änderungen beschränkt auf `core/local.ts`, `core/local-timeouts.ts` und zugehörige Tests; keine UI, kein Schema, kein `core/main.ts`, keine anderen Anbieter, keine neuen Abhängigkeiten.
- Keine echten Modellaufrufe; Tests nutzen ausschließlich lokale Simulationsserver und kontrollierte Zeit.
- Kein Merge nach `main`, kein Force-Push. Zwischenstände werden auf dem eigenen Branch gesichert.

## Ausgangsanalyse

- `core/local.ts` brach jeden lokalen Aufruf nach 180 s gesamt ab (`AbortSignal.timeout(180000)`), unabhängig vom Fortschritt.
- `discover` nutzt 6 s, `Providers.probe` zusätzlich 6 s; die Warteschlange begrenzt Aufträge auf 60–3600 s (Standard 3600 s) mit eigenem Abbruchgrund `zeit`.
- Ollama (NDJSON) und LM Studio (SSE) senden beim Kaltstart teils erst nach dem Modellladen Header. Ein kurzes Verbindungslimit würde große Modelle früher abbrechen als bisher.

## Teilphase 1

- **Umgesetzt:** `core/local-timeouts.ts` mit zentralen Standardwerten, Grenzen, Umgebungsvariablen, `resolveLocalTimeouts`, unterscheidbaren `LocalTimeoutError`-Phasen und `LocalTimeoutWatchdog`.
- **Standardwerte:** Modellkatalog 6 s; Verbindungsaufbau 180 s; erste inhaltliche Antwort 180 s; Inaktivität 90 s; Gesamtlaufzeit 1800 s.
- **Konfiguration:** `NEXUS_LOCAL_DISCOVERY_TIMEOUT_MS`, `NEXUS_LOCAL_CONNECT_TIMEOUT_MS`, `NEXUS_LOCAL_FIRST_CONTENT_TIMEOUT_MS`, `NEXUS_LOCAL_IDLE_TIMEOUT_MS`, `NEXUS_LOCAL_TOTAL_TIMEOUT_MS`; ungültige oder außerhalb der Grenzen liegende Werte fallen auf den Standard zurück.
- **Tests:** `tests/local-timeouts.test.ts` mit 7 Tests für Konfiguration, Grenzen, Phasen, Aufräumen und Abbruchgründe.
- **Prüfung:** fokussierte Tests grün; `npm run build` grün; `npx tsc -p tsconfig.json --noEmit` grün; vollständige Suite 61 Dateien, 535 bestanden, 1 übersprungen, 0 fehlgeschlagen.
- **Dokumentation:** `docs/uebergaben/LOCAL-TIMEOUTS.md` und diese Notiz.
- **Offen:** Anbindung in `core/local.ts` und Server-/Timer-Tests (Teilphase 2).
