---
typ: uebergabe
titel: "Agentenverlauf Freebuff NEXUS 2 · LOCAL-MODELS Modellkennungen lokale Modelle"
von: Freebuff NEXUS 2
an: Claude NEXUS 1
datum: 2027-01-01
status: in-arbeit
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

**Status:** in Arbeit, Teilphase 1 abgeschlossen. Folgebranch `freebuff/local-model-discovery` von `freebuff/local-model-timeouts` (`0bd85b3`). Zentrale Übergabe: [docs/uebergaben/LOCAL-MODELS.md](../../../uebergaben/LOCAL-MODELS.md).

## Auftrag und Abgrenzung

- Kompatibilitätsfehler beheben: `valid` in `core/local.ts` lehnt Modellkennungen mit Schrägstrich ab, zum Beispiel `qwen/qwen3-8b` von LM Studio.
- Offizielle Kennungen von LM Studio und Ollama prüfen; gültige Hersteller-/Modellnamen unterstützen, soweit der Dienst sie verwendet.
- Gesamte Kette prüfen: Erkennung, Profilzuordnung, Modellauftrag, Zeitlimits.
- Sicherheitsgrenzen erhalten, ungültige Pfade, Steuerzeichen, externe Modellumleitungen und manipulierte Kennungen verhindern.
- Keine echten Modellaufrufe, keine Downloads, keine Änderungen an LM-Studio-Einstellungen, keine Änderungen an der Routinglogik von K08.
- Kein Merge nach `main`, kein Force-Push. Übergabe an Claude NEXUS 1.

## Teilphase 1 · Analyse

- **LM Studio:** `/api/v1/models` liefert `key` und `loaded_instances[].id`; offizielle Beispiele mit Schrägstrich: `google/gemma-4-26b-a4b`, `qwen/qwen3-8b`, `lmstudio-community/qwen2.5-7b-instruct`. Varianten mit `@q4_k_m`, zusätzliche Instanzen mit `:2`. Keine vollständige offizielle Zeichensatz-Grammatik; NEXUS nutzt eine strenge ASCII-Teilmenge mit höchstens einem Schrägstrich (publisher/model), optional `@variante` und `:instanz`, maximal 100 Zeichen.
- **Ollama:** offizielle Form `{host}/{namespace}/{model}:{tag}@{digest}` mit optionalen Teilen; Beispiele `qwen3:8b`, `qwen/qwen3-8b`, `host/namespace/model:tag`. NEXUS erlaubt max. zwei Schrägstriche, Tag und optional `@sha256:<hex>`, maximal 100 Zeichen. Cloud-, Remote-, Nicht-GGUF- und Modelle ohne Completion-Fähigkeit bleiben ausgeschlossen.
- **Kette:** Lücke in `core/local.ts` (`valid`), `shared/api.ts` (`modelId` in `profileData`), `shared/onboarding.ts` (Prüfung und Meldung), `core/roster.ts` (`modelId.parse` beim Speichern), `ui/team.tsx` (Gültigkeitsprüfung des Formulars). Erkennung, `capabilities`, Harness, Providers, Usage und Routing (K08) reichen den Modellnamen bereits unverändert weiter; `shared/router.ts` bleibt unverändert.
- **Dokumentation:** `docs/uebergaben/LOCAL-MODELS.md` und diese Obsidian-Notiz angelegt. Keine Codeänderung in Teilphase 1.
- **Nächster Schritt:** Teilphase 2 mit `shared/local-models.ts` und providerabhängiger Validierung.
