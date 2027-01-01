---
typ: uebergabe
titel: "Agentenverlauf Freebuff NEXUS 2 · LOCAL-MODELS Modellkennungen lokale Modelle"
von: Freebuff NEXUS 2
an: Claude NEXUS 1
datum: 2027-01-01
status: fertig
kennung: LOCAL-MODELS
branch: freebuff/local-model-discovery
basis_branch: freebuff/local-model-timeouts
basis_commit: 0bd85b3c1089bba4517185d8383828b6b44d4c1c
erstellt: 2027-01-01
aktualisiert: 2027-01-01
quellen:
  - "Benutzerauftrag LOCAL-MODELS vom 01.01.2027"
  - "docs/uebergaben/LOCAL-MODELS.md"
  - "LM Studio GET /api/v1/models: https://lmstudio.ai/docs/developer/rest/list"
  - "LM Studio model.yaml: https://lmstudio.ai/docs/app/modelyaml"
  - "Ollama API: https://github.com/ollama/ollama/blob/main/docs/api.md"
  - "Ollama Namensgrammatik: https://github.com/ollama/ollama/blob/main/types/model/name.go"
tags:
  - nexus
  - agentenverlauf
  - freebuff-nexus-2
  - local-models
  - modellkennungen
---

# Agentenverlauf Freebuff NEXUS 2 · LOCAL-MODELS

**Status:** fertig. Folgebranch `freebuff/local-model-discovery` von `freebuff/local-model-timeouts` (`0bd85b3`). Zentrale Übergabe: [docs/uebergaben/LOCAL-MODELS.md](../../../uebergaben/LOCAL-MODELS.md). Kein Merge nach `main`, kein Force-Push. Remote-`main` steht unabhängig auf `74a51f6`; die LOCAL-MODELS-Commits sind nicht in `main`.

## Auftrag und Abgrenzung

- Kompatibilitätsfehler beheben: `valid` in `core/local.ts` lehnte Modellkennungen mit Schrägstrich ab, zum Beispiel `qwen/qwen3-8b` von LM Studio.
- Offizielle Kennungen von LM Studio und Ollama prüfen; gültige Hersteller-/Modellnamen unterstützen, soweit der Dienst sie verwendet.
- Gesamte Kette prüfen: Erkennung, Profilzuordnung, Modellauftrag, Zeitlimits.
- Sicherheitsgrenzen erhalten, ungültige Pfade, Steuerzeichen, externe Modellumleitungen und manipulierte Kennungen verhindern.
- Keine echten Modellaufrufe, keine Downloads, keine Änderungen an LM-Studio-Einstellungen, keine Änderungen an der Routinglogik von K08.

## Teilphase 1 · Analyse

- **LM Studio:** `/api/v1/models` liefert `key` und `loaded_instances[].id`; offizielle Beispiele mit Schrägstrich: `google/gemma-4-26b-a4b`, `qwen/qwen3-8b`, `lmstudio-community/qwen2.5-7b-instruct`. Varianten mit `@q4_k_m`, zusätzliche Instanzen mit `:2`. NEXUS nutzt eine strenge ASCII-Teilmenge mit höchstens einem Schrägstrich (`publisher/model`), optional `@variante` und `:instanz`, maximal 100 Zeichen.
- **Ollama:** offizielle Form `{host}/{namespace}/{model}:{tag}@{digest}` mit optionalen Teilen; Beispiele `qwen3:8b`, `qwen/qwen3-8b`, `host/namespace/model:tag`. NEXUS erlaubt max. zwei Schrägstriche, Tag und optional `@sha256:<hex>`, maximal 100 Zeichen. Cloud-, Remote-, Nicht-GGUF- und Modelle ohne Completion-Fähigkeit bleiben ausgeschlossen.
- **Kette:** Lücken in `core/local.ts` (`valid`), `shared/api.ts` (`modelId` in `profileData`), `shared/onboarding.ts`, `core/roster.ts` (`modelId.parse`) und `ui/team.tsx`. Erkennung, `capabilities`, Harness, Providers, Usage und Routing (K08) reichen den Modellnamen unverändert weiter; `shared/router.ts` bleibt unverändert.
- **Dokumentation:** `docs/uebergaben/LOCAL-MODELS.md` und diese Obsidian-Notiz angelegt. Commits Teilphase 1: `dc33b8d` (zentral), `75700fc` (Obsidian).

## Teilphase 2 · Umsetzung

- **`shared/local-models.ts` (neu):** `LOCAL_MODEL_MAX_LENGTH = 100` und `validLocalModelId(provider, value)` mit getrennten Mustern für `studio` (höchstens ein Schrägstrich, optional `@variante`, `:instanz`) und `ollama` (höchstens zwei Schrägstriche, optional Tag und `@sha256:<64 hex>`). Lehnt Nicht-Strings, leere Werte, Überlänge und jede Kennung mit `cloud` ab.
- **`core/local.ts`:** nutzt `validLocalModelId`; `discover` prüft LM-Studio-Instanzen inklusive `instance.remote_host`/`instance.remote_model`, dedupliziert und sortiert; `localChat` weist ungültige Kennungen vor jedem Netzzugriff und vor der Watchdog-Erzeugung mit `Ungültige lokale Modellkennung.` ab; exakter Modellabgleich bleibt.
- **`shared/api.ts`:** `profileModelId`, `validProfileModel`, `parseProfileModel`; `profileData` über `profileBase.superRefine(checkProfileModel)`; `profileFileData` mit optionalem `instructions` und derselben Prüfung; `teamAction` nutzt `profileData.safeExtend`. Nichtlokale Anbieter behalten `modelId`.
- **`core/roster.ts`:** `parseProfileModel(action.provider, action.model ?? '')` beim Einzelspeichern; Import weiter über `profileImport`.
- **`shared/profiles.ts`:** `profileFileData` für Import/Export; `validateNames` unverändert über `profileData`.
- **`shared/onboarding.ts`:** `validProfileModel` und lokale Fehlermeldung mit `/` und `@`.
- **`ui/team.tsx`:** Speichern-Button prüft `validProfileModel`; getrennte lokale/CLI-Hilfetexte; keine Umgestaltung und keine Routingänderung.
- **Unverändert:** `shared/router.ts`, `shared/plan.ts`, `core/harness.ts`, `core/chat.ts`, `core/runner.ts`, `core/providers.ts`, `core/usage.ts`, `core/local-timeouts.ts`, DB-Schema, IPC, `core/main.ts`, Abhängigkeiten, andere Anbieter.
- **Commits Teilphase 2:** `3e1c1d6` (Validierung, Profile-Import/Export, Kern), `28b7226` (Profil-Schema), `1f1ce17` (Roster/Onboarding), `0ec85b0` (UI), `3458cf6` (Testhelfer/Zeitlimits), `0ca8793` (Kern-Tests). Alle Blob-Hashes gegen `FETCH_HEAD` geprüft.

## Teilphase 3 · Tests und Übergabe

- Neue Tests: `tests/local-models.test.ts` (10), `tests/local-models-timeouts.test.ts` (5), Helfer `tests/local-models-helpers.ts`.
- Abdeckung: gültige/ungültige Kennungen inklusive Pfade, Steuerzeichen, Unicode, Länge und Cloud; mehrere geladene LM-Studio-Modelle/Instanzen; Ollama-Namensraum und `/api/show`; Profilkette Schema/Import/Export/Onboarding/`capabilities`; `Harness` → `Providers.invoke` → JSON-Body/Usage; parallele Aufrufe; verschwundene und geänderte Kennungen ohne Fuzzy-Aufruf; SSE- und NDJSON-Formate; LOCAL-TIMEOUTS (ungültige Kennung ohne Netz/Timer, langsame Erkennung mit `connect`-Limit, parallele Modelle mit getrenntem `idle`-Limit).
- Prüfungen auf finalem Remote-Stand: `tsc --noEmit` Exit 0; `npm run build` Exit 0; neue Tests 15/15; `TMPDIR=/dev/shm npm test` 65 Dateien bestanden, 563 bestanden, 1 übersprungen; `node --test tests/ram-checks.mjs` 12/12; Prettier-Check Exit 0; `git diff --check` Exit 0.
- **Grenzen:** keine echten Modellaufrufe, keine Downloads, keine Prüfung mit echten Ollama-/LM-Studio-Diensten, Windows, macOS oder Elektron-Oberfläche. UI-Anpassung nicht visuell im Browser geprüft. LM Studio `key` bleibt auf strenge Teilmenge begrenzt; Kennungen über 100 Zeichen und mehrere Schrägstriche bei LM Studio bleiben ausgeschlossen.
- **Übergabe an Claude NEXUS 1:** Branch `freebuff/local-model-discovery` prüfen und integrieren; Remote-Commit und Blob-Hashes gegen `FETCH_HEAD` bestätigt. Kein Merge nach `main`, kein Force-Push.
