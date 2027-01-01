# LOCAL-MODELS · Kompatible Modellkennungen für lokale KI-Modelle

Branch: `freebuff/local-model-discovery` · Ausgangspunkt: `freebuff/local-model-timeouts` (`0bd85b3c1089bba4517185d8383828b6b44d4c1c`, enthält LOCAL-TIMEOUTS)
Status: fertig. Analyse, Umsetzung, Tests und Dokumentation sind abgeschlossen; Übergabe an Claude NEXUS 1 zur Prüfung und Integration.
Bereit zur Integration: ja, nach Prüfung durch Claude NEXUS 1. Kein Merge nach `main`, kein Force-Push.

Hinweis zum Remote-Stand: `main` wurde von anderer Stelle unabhängig auf `74a51f6d1aa3aa0365713f795b19a98fa7593e9d` (PR #10) fortgeführt. Dieser Branch bleibt auf Basis `0bd85b3`; die LOCAL-MODELS-Commits sind nicht in `main` enthalten.

## Änderungen für den Nutzer

Lokale Modellkennungen mit Hersteller- und Modellbezeichnung (zum Beispiel `qwen/qwen3-8b`) werden jetzt von der Erkennung über die Profilzuordnung bis zum Modellauftrag unterstützt, soweit der jeweilige lokale Dienst sie verwendet. Sicherheitsgrenzen für lokale Modelle bleiben erhalten. Andere Anbieter und die Routinglogik von K08 werden nicht geändert. Es gibt keine echten Modellaufrufe, keine Downloads und keine Änderungen an LM-Studio-Einstellungen.

## Teilphase 1 · Analyse der offiziellen Kennungen

### LM Studio

Offizielle Quellen (abgerufen am 01.01.2027):

- [GET /api/v1/models](https://lmstudio.ai/docs/developer/rest/list): Liefert `models[]` mit `type` (`llm`, `embedding`, `decision`), `publisher`, `key` („Unique identifier for the model“), `display_name`, `loaded_instances[].id` („Unique identifier for the loaded model instance“), optional `variants`/`selected_variant` und `remote_host`/`remote_model`-Feldern, die NEXUS ausschließt.
- Offizielle Beispiele: `"key": "google/gemma-4-26b-a4b"` mit `"loaded_instances": [{"id": "google/gemma-4-26b-a4b"}]`, `"key": "deepseek-r1"`, `"key": "text-embedding-nomic-embed-text-v1.5-embedding"`, Varianten wie `google/gemma-4-26b-a4b@q4_k_m`.
- [model.yaml](https://lmstudio.ai/docs/app/modelyaml): Der kanonische Modellname hat die Form `publisher/model`, Beispiel `qwen/qwen3-8b`. Konkrete Basis-Schlüssel haben ebenfalls einen Schrägstrich, zum Beispiel `lmstudio-community/qwen3-8b-gguf`.
- [lms get](https://lmstudio.ai/docs/cli/get) und [lms load](https://lmstudio.ai/docs/cli/local-models/load): Quantisierung wird mit `@` adressiert (`llama-3.1-8b@q4_k_m`); geladene Instanzen können eine eigene Kennung oder automatisch einen Zähler (`model:2`) erhalten.
- Beobachtete `/v1/models`-Kennungen mit Schrägstrich: `deepseek/deepseek-r1-0528-qwen3-8b`, `qwen/qwen2.5-vl-7b` (LM Studio JS Issue #325).
- `/v1/chat/completions` verwendet laut offiziellen Beispielen dieselbe Kennung im JSON-Feld `model`, zum Beispiel `lmstudio-community/qwen2.5-7b-instruct` oder `qwen/qwen3-8b`. Die Dokumentation nennt keine vollständige Zeichensatz-Grammatik für `key`; NEXUS bleibt deshalb bei einer eigenen strengen ASCII-Teilmenge statt beliebiger Zeichen.

**NEXUS-Unterstützung für LM Studio:** optional ein Hersteller-/Modellpaar mit genau einem Schrägstrich (`publisher/model`), optional eine Variante mit `@` und optional eine Instanzkennung mit `:`. Beispiele: `qwen/qwen3-8b`, `google/gemma-4-26b-a4b`, `qwen/qwen3-8b@q4_k_m`, `qwen/qwen3-8b:2`, `deepseek-r1`. Keine führenden, doppelten oder abschließenden Schrägstriche, keine Punktsegmente wie `..`, keine Leerzeichen, Steuerzeichen oder Unicode-Zeichen. Maximale Länge bleibt 100 Zeichen. Zeichenvorrat: Buchstaben, Zahlen, `.` `_` `-`, optional `/`, `@`, `:` in der genannten Reihenfolge.

### Ollama

Offizielle Quellen (abgerufen am 01.01.2027):

- [Ollama API-Dokumentation](https://github.com/ollama/ollama/blob/main/docs/api.md): Modellnamen haben die Form `model:tag`; `model` kann einen Namensraum wie `example/model` haben. Beispiele: `orca-mini:3b-q8_0`, `llama3:70b`. Das Tag ist optional und wird sonst als `latest` behandelt. Die Push-Beschreibung nennt ausdrücklich `<namespace>/<model>:<tag>`.
- [Ollama `types/model/name.go`](https://github.com/ollama/ollama/blob/main/types/model/name.go): vollständige Form `{host}/{namespace}/{model}:{tag}@{digest}` mit optionalen Teilen. Host: Buchstaben, Zahlen, `_`, `-`, `.`, `:`; Namespace: Buchstaben, Zahlen, `_`, `-`; Modell und Tag: Buchstaben, Zahlen, `_`, `-`, `.`; Slash trennt die Teile. Registry-Host, Namespace `library` und Tag `latest` sind Standardwerte.
- [GET /api/tags](https://docs.ollama.com/api/tags): Liefert `models[]` mit `name` und `model`; bei abweichendem Host oder Namespace enthält der angezeigte Name entsprechende Schrägstriche (`namespace/model:tag` beziehungsweise `host/namespace/model:tag`).
- `POST /api/show` liefert Metadaten wie `details`, `model_info`, `capabilities`, `thinking`, aber keine verlässliche kanonische Namensrückgabe. NEXUS sendet den erkannten Namen unverändert als JSON-Feld `model`.
- Ollama Cloud wird weiterhin ausgeschlossen: Jede Kennung mit `cloud` (unabhängig von Groß-/Kleinschreibung) sowie Modelle mit `remote_host`/`remote_model` werden nicht angeboten oder aufgerufen.

**NEXUS-Unterstützung für Ollama:** `model[:tag]`, `namespace/model[:tag]`, `host/namespace/model[:tag]` sowie optional ein Digest `@sha256:<64 Hexzeichen>`. Zeichenvorrat: Buchstaben, Zahlen, `.` `_` `-`, `:` und `/` nach den offiziellen Komponentenregeln; Host zusätzlich mit `:` für Ports. Beispiele: `qwen3:8b`, `qwen/qwen3-8b`, `qwen/qwen3-8b:latest`, `hf.co/CompendiumLabs/bge-m3:latest`. Maximale Länge bleibt 100 Zeichen; Kennungen mit mehr als zwei Schrägstrichen, leeren Segmenten, Punktsegmenten wie `..`, führendem oder abschließendem Schrägstrich, Leerzeichen, Steuerzeichen oder Unicode werden abgelehnt.

### Gemeinsame Sicherheitsgrenzen

- Maximale Länge 100 Zeichen (bisherige Grenze in `modelId`, UI-Eingabe und Profil).
- Nur druckbares ASCII nach den jeweiligen Komponentenregeln; keine Steuerzeichen, Leerzeichen, Zeilenumbrüche, Backslashes, Prozentkodierung oder Unicode-Täuschzeichen.
- Keine Pfade: kein führender/abschließender/doppelter Schrägstrich, keine `.`-/`..`-Segmente, kein `file://`, `http://` oder `/`-Präfix.
- Keine externen Modellumleitungen: feste Loopback-Adressen (`127.0.0.1:11434` für Ollama, `127.0.0.1:1234` für LM Studio), feste Pfade, `redirect: 'error'`, Modellkennung nur im JSON-Feld `model`, Ausschluss von `remote_host`, `remote_model` und `cloud`-Kennungen.
- Keine Downloads, kein Laden/Entladen, kein Starten von Diensten und keine Änderungen an LM-Studio-Einstellungen. NEXUS nutzt weiterhin nur `GET /api/tags`, `POST /api/show`, `POST /api/chat`, `GET /api/v1/models` und `POST /v1/chat/completions`.
- Bestehende Grenzen bleiben: höchstens 100 gelistete Modelle, 5 MiB JSON-Antwort, 48.000 Zeichen Ausgabe, 2 Mio. Zeichen Puffer, 200.000 Zeichen Strom, unveränderte Zeitlimits aus LOCAL-TIMEOUTS.

## Teilphase 2 · Umsetzung

- **`shared/local-models.ts` (neu):** `LOCAL_MODEL_MAX_LENGTH = 100` und `validLocalModelId(provider, value)` mit getrennten Mustern für LM Studio (`studioPattern`, höchstens ein Schrägstrich) und Ollama (`ollamaPattern`, höchstens zwei Schrägstriche, Tag/Digest). Lehnt Nicht-Strings, leere Werte, Überlänge und jede Kennung mit `cloud` ab.
- **`core/local.ts`:** importiert `validLocalModelId`, entfernt den alten `valid`-Filter; `discover` prüft LM-Studio-Instanzen inklusive `instance.remote_host`/`instance.remote_model`, dedupliziert Namen und sortiert; Ollama prüft Namen und bestehende Remote-/Größen-/Show-Grenzen. `localChat` weist ungültige Kennungen vor jedem Netzzugriff und vor der Watchdog-Erzeugung mit `Ungültige lokale Modellkennung.` ab; der Modellabgleich bleibt exakt (`m.name === name`).
- **`shared/api.ts`:** `profileModelId` (Trim, max. 100) und providerabhängige Prüfung `validProfileModel`/`parseProfileModel`. `profileData` nutzt `profileBase.superRefine(checkProfileModel)`; `profileFileData` erlaubt optionales `instructions` mit derselben Prüfung; `teamAction` nutzt `profileData.safeExtend`. Nichtlokale Anbieter behalten `modelId` unverändert.
- **`core/roster.ts`:** Einzelprofil-Speicherung nutzt `parseProfileModel(action.provider, action.model ?? '')`; Import prüft weiterhin `profileImport`.
- **`shared/profiles.ts`:** Import/Export prüfen Profile über `profileFileData`; `validateNames` nutzt weiterhin Profilfelder über `profileData`.
- **`shared/onboarding.ts`:** `problems` nutzt `validProfileModel`; lokale Fehlermeldung nennt die erlaubten Zeichen einschließlich `/` und `@`.
- **`ui/team.tsx`:** Gültigkeitsprüfung des Speichern-Buttons nutzt `validProfileModel`; getrennte Hilfetexte für lokale und CLI-Kennungen. Minimale Änderung, keine Umgestaltung der Oberfläche.
- **Unverändert:** `shared/router.ts` und `shared/plan.ts` (Routing K08), `core/harness.ts`, `core/chat.ts`, `core/runner.ts`, `core/providers.ts`, `core/usage.ts`, `core/local-timeouts.ts`, Datenbankschema, IPC, `core/main.ts`, Abhängigkeiten und andere Anbieter.

### Prüfung der Verarbeitungskette nach der Umsetzung

| Schritt | Datei | Ergebnis |
|---|---|---|
| Erkennung Ollama | `core/local.ts` `discover` / `inspect` | Namensraum, Tag und Digest nach offizieller Grammatik; `/api/show` und `/api/chat` senden den Namen unverändert als JSON. Remote-/Cloud-/Nicht-GGUF-/Embedding-Modelle bleiben ausgeschlossen. |
| Erkennung LM Studio | `core/local.ts` `discover` | `publisher/model`, Variante und Instanz werden erkannt; nur geladene `llm`-Instanzen ohne Remote-Flags; eindeutige, sortierte Liste. `m.key` ersetzt keine ungeladenen Modelle. |
| Dienstanzeige / Fähigkeiten | `core/providers.ts`, `shared/capabilities.ts` | Unverändert; exakter Modellabgleich funktioniert mit Schrägstrich, Instanz und Tag. |
| Onboarding | `shared/onboarding.ts` | Prüft mit derselben providerabhängigen Regel; lokale Schrägstrich-Kennung wird akzeptiert, CLI-Schrägstrich abgelehnt. |
| Profilschema / Import-Export | `shared/api.ts`, `shared/profiles.ts` | Speichern, `teamAction`, Import, Export und Datei ohne `instructions` funktionieren; andere Anbieter bleiben streng. |
| Profil speichern | `core/roster.ts` | Einzel- und Importpfad validieren providerabhängig; `capture`/`authorize` verlangen weiterhin eine nichtleere lokale Modellkennung. |
| Profil-UI | `ui/team.tsx` | Speichern-Button akzeptiert gültige lokale Schrägstrich-Kennungen; ungültige lokale und CLI-Schrägstriche bleiben gesperrt. |
| Modellauftrag | `core/harness.ts`, `core/chat.ts`, `core/runner.ts`, `core/usage.ts`, `core/providers.ts` | Reichen den Modellnamen unverändert weiter; Usage speichert ihn exakt. Test über Harness und Providers bis zum JSON-Body. |
| Lokaler Aufruf | `core/local.ts` `localChat` | Validiert vor Netz und Watchdog, gleicht exakt ab und sendet `name` im JSON-Feld `model`; verschwundene/geänderte Kennungen führen nicht zu Fuzzy-Aufrufen. |
| Routing K08 | `shared/router.ts`, `shared/plan.ts` | Nicht geändert; arbeitet mit denselben exakten Fähigkeiten wie zuvor. |
| Zeitlimits | `core/local.ts`, `core/local-timeouts.ts` | Watchdog unverändert; ungültige Kennung erzeugt keine Timer, langsame Erkennung unterliegt dem Verbindungslimit, parallele Modelle bleiben getrennt. |

## Teilphase 3 · Tests und Prüfung

Neue Dateien: `tests/local-models.test.ts` (10 Tests), `tests/local-models-timeouts.test.ts` (5 Tests), gemeinsame Helfer `tests/local-models-helpers.ts` (kein Testlauf). Abgedeckt:

- Gültige und ungültige Kennungen für LM Studio und Ollama: Hersteller/Modell, Variante, Instanz, Tag, Digest, Host/Namespace, Pfade, Steuerzeichen, Leerzeichen, Unicode, Länge, Cloud, Provider-Trennung.
- Mehrere gleichzeitig geladene LM-Studio-Modelle und -Instanzen, Deduplizierung, Remote-Flags an Modell und Instanz; Ollama mit Namensraum und `/api/show`-Prüfung.
- Profilkette: `teamAction`/`profileData`, `Roster.save` einzeln und als Import, `profileExport`/`parseProfiles` mit und ohne `instructions`, Onboarding, `capabilities`, `Harness` → `Providers.invoke` → JSON-Body → Usage.
- Mehrere parallele `localChat`-Aufrufe mit unterschiedlichen Schrägstrich-Kennungen; verschwundene und geänderte LM-Studio- sowie Ollama-Kennungen ohne Fuzzy-Aufruf; Profilaktualisierung.
- Antwortformate: LM-Studio-SSE mit Kommentar, Rollen-, leeren, Inhalts-, Nutzungs- und Abschlussereignissen; Ollama-NDJSON mit Denkblock, leerem Inhalt und Zählern.
- LOCAL-TIMEOUTS: manipulierte Kennung ohne Netzzugriff und ohne Timer; langsame Erkennung mit `connect`-Limit; parallele Modelle mit getrenntem `idle`-Limit und Aufräumen von Streams und Timern.

Ergebnisse auf dem finalen Remote-Stand (`0ca8793`):

| Prüfung | Ergebnis |
|---|---|
| `npx tsc -p tsconfig.json --noEmit` | Exit 0 |
| `npm run build` | Exit 0 |
| `npx vitest run tests/local-models.test.ts tests/local-models-timeouts.test.ts` | 2 Dateien, 15/15 Tests bestanden |
| `TMPDIR=/dev/shm npm test` | 65 Testdateien bestanden; 563 bestanden, 1 übersprungen (564) |
| `node --test tests/ram-checks.mjs` | 12/12 bestanden |
| `npx prettier --check` auf alle geänderten/neuen Quell- und Testdateien | Exit 0 |
| `git diff --check` | Exit 0 |
| Blob-Abgleich aller zehn hochgeladenen Dateien gegen `FETCH_HEAD` | alle identisch |

## Verlauf

| Datum | Teilphase | Ergebnis | Commit auf `freebuff/local-model-discovery` |
|---|---|---|---|
| 01.01.2027 | Teilphase 1 | Offizielle Kennungsformate recherchiert, NEXUS-Teilmenge festgelegt, Verarbeitungskette geprüft, Dokumentation angelegt | `dc33b8d7c9bd49de395ee12672fbb1af50905997` (zentral), `75700fc3cd1686e8999ce4a85de73ca7b1a3bf32` (Obsidian) |
| 01.01.2027 | Teilphase 2 | Gemeinsame Validierung, Erkennung/Deduplizierung, Profilkette, UI-Prüfung und Tests umgesetzt | `3e1c1d6` (Validierung + Kern), `28b7226` (Profil-Schema), `1f1ce17` (Roster/Onboarding), `0ec85b0` (UI), `3458cf6` (Testhelfer/Zeitlimits), `0ca8793` (Kern-Tests) |
| 01.01.2027 | Teilphase 3 | Build, vollständige Suite, Formatierung, Blob-Abgleich und Abschlussdokumentation; Übergabe an Claude NEXUS 1 | Abschlussdokumentation auf der Remote-Spitze dieses Branches |

## Entscheidungen

- **Eigene Hilfsdatei `shared/local-models.ts`:** Eine gemeinsame, reine Validierung für Kern und Oberfläche, damit Erkennung, Profilschema und UI dieselbe Regel verwenden. `modelId` bleibt für CLI- und API-Anbieter unverändert.
- **Keine Aufweichung für andere Anbieter:** Schrägstrich, `@` und Instanz-Suffixe werden nur bei `ollama` und `studio` erlaubt. Codex, Claude Code, OpenAI, Anthropic und kompatible APIs behalten ihre bisherige Prüfung.
- **LM Studio höchstens ein Schrägstrich:** Offiziell dokumentiert ist `publisher/model`; mehrfache Schrägstriche sind für `key` nicht belegt und werden als Pfadrisiko abgelehnt. `key` bleibt opak; NEXUS verwendet weiterhin die geladenen Instanzkennungen aus `loaded_instances[].id`.
- **Ollama nach offizieller Grammatik:** bis zu zwei Schrägstriche (Host und Namespace), Tag und optional Digest. Länge bleibt bei 100 Zeichen, Digest nur mit gültigem `sha256:`-Hexwert.
- **Cloud-Sperre bleibt pauschal:** Jede Kennung mit `cloud` wird weiterhin verworfen, auch wenn dadurch einzelne harmlose Namen entfallen. Das erhält die bisherige Sicherheitsgrenze.
- **Minimale UI-Anpassung:** `ui/team.tsx` musste angepasst werden, weil sonst der Speichern-Button Schrägstrich-Kennungen sperrt. Keine Routingänderung, kein `core/main.ts`, kein DB-Schema.

## Fehler und Lösungen

- **Kompatibilitätsfehler bestätigt und behoben:** `valid` in `core/local.ts` erlaubte keinen Schrägstrich. Dieselbe Lücke bestand in `modelId` (`shared/api.ts`), `shared/onboarding.ts`, `core/roster.ts` und `ui/team.tsx`. Gelöst durch providerabhängige Validierung mit gemeinsamer Hilfsdatei.
- **Keine Deduplizierung:** `discover` konnte dieselbe LM-Studio-Instanzkennung mehrfach aufnehmen. Gelöst durch `seen`-Set und sortierte Ausgabe.
- **Zod 4 mit Refinement:** `.extend()` auf einem Schema mit `superRefine` wirft `Cannot overwrite keys on object schemas containing refinements. Use .safeExtend() instead.` `.safeExtend()` mit optionaler Überschreibung von `instructions` schlug in TypeScript fehl. Gelöst durch `profileFileData` als `z.strictObject({ ...profileBase.shape, instructions: profileBase.shape.instructions.optional() })` mit derselben `superRefine`-Prüfung.
- **Testdatei für Upload geteilt:** Die neue Testdatei wurde in Kern-Tests, Laufzeit-/Zeitlichttests und gemeinsame Helfer geteilt; alle Uploads wurden per Git-Blob-Hash gegen `FETCH_HEAD` verglichen.

## Gemeinsame Änderungen

Keine Änderung an Datenbankschema, IPC, `core/main.ts`, Abhängigkeiten oder anderen Anbietern. Die gemeinsame Datei `shared/api.ts` und die Gültigkeitsprüfung in `ui/team.tsx` waren für die providerabhängige Profilprüfung nötig; beides ist minimal und in dieser Datei dokumentiert. Abstimmung mit dem Integrationsverantwortlichen (Claude NEXUS 1) erfolgt über diese Übergabe.

## Sicherheit

Lokale Modellkennungen sind auf 100 Zeichen und druckbares ASCII mit den dienstspezifischen Trennzeichen begrenzt. Pfadsegmente, Steuerzeichen, Unicode-Täuschzeichen und externe Umleitungen werden abgelehnt. Modelle mit `cloud`, `remote_host` oder `remote_model` bleiben ausgeschlossen; die Modellkennung wird nur im JSON-Feld `model` an feste Loopback-Adressen gesendet, mit `redirect: 'error'`. Ungültige Kennungen werden vor jedem Netzzugriff und vor der Timer-Erzeugung abgewiesen. Es gibt keine Downloads und keine Änderung an LM-Studio-Einstellungen.

## Offen und Grenzen

- Echte Ollama-/LM-Studio-Dienste, Windows, macOS und Elektron-Oberfläche wurden nicht geprüft (keine echten Modellaufrufe, keine Downloads).
- Die UI-Anpassung in `ui/team.tsx` ist durch Typprüfung, Build und Schematests abgesichert, aber nicht im Browser/Electron visuell geprüft.
- LM Studio dokumentiert keinen vollständigen Zeichensatz für `key`; NEXUS unterstützt eine strenge Teilmenge. Kennungen über 100 Zeichen bleiben wie bisher ausgeschlossen. Mehrfache Schrägstriche in LM-Studio-Schlüsseln werden nicht unterstützt, weil sie nicht offiziell belegt sind.
- Der Branch basiert auf `freebuff/local-model-timeouts` (`0bd85b3`); `main` ist inzwischen unabhängig auf `74a51f6` fortgeschritten. Für eine spätere Integration sind beide Branches getrennt zu prüfen; es erfolgte kein Merge und kein Force-Push.

## Übergaben

- **Claude NEXUS 1:** Übernimmt Prüfung und Integration von `freebuff/local-model-discovery`. Die angepasste Kette, Entscheidungen, Testabdeckung und Prüfergebnisse stehen oben; alle hochgeladenen Dateien wurden per Blob-Hash gegen `FETCH_HEAD` bestätigt. Keine echten Modellaufrufe durchgeführt.
