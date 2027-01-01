# SKILLS-INTEGRATION · Technische Vorbereitung der Skill- und Wissensfunktionen

Branch: `freebuff/skills-integrationspruefung` · Ausgangspunkt: `main` `6ef8df2984c9831c04b130f779a2e6e998a07d55`
Vorschlag für den Status: Prüfung abgeschlossen; keine eigenständige Integration nach `main`
Bereit zur Integration: ja, als Grundlage für Claude NEXUS 1; die Branches selbst wurden nicht verändert

## Auftrag und Ergebnis

Geprüft wurden `freebuff/j11-wissen-skills`, `freebuff/k10-skill-editor`, `freebuff/k11-skill-auswahl`, `freebuff/k11-upload-tmp` und `claude/ob03-projektgedaechtnis` gegen `main` `6ef8df2…` (Stand 31.12.2026). Die testweise Kombination aus K11 (enthält K10), J11 und OB03 auf `main` wurde in einem separaten lokalen Arbeitsbaum gebaut und getestet. Build bestanden, vollständiger Testlauf 573 bestanden, 1 übersprungen (574), 11 eigene künstliche Probetests bestanden. Keine echten Modellaufrufe, kein Force-Push, keine Änderung an `main`, an den Originalbranches oder an Nutzerprofilen.

## Phase A · Bestandsaufnahme

### Branches und Commits

| Branch | Stand | Basispunkt | Abstand zu `main` | In `main`? | Inhalt |
|---|---|---|---|---|---|
| `main` | `6ef8df2984c9831c04b130f779a2e6e998a07d55` | – | – | – | K03, K04, K05, L03, L11, J10 und frühere Integrationen |
| `freebuff/k10-skill-editor` | `6696f97e41fd89f4ae8104e739e5bcf92ca3d105` | `b00cfc5` | 2 vor, 30 hinter | nein | Skill-Bibliothek, Editor, Import/Export, `core/skill-library.ts`, `shared/skill-editor.ts`, `ui/skill-library*`, Tests, Doku |
| `freebuff/k11-skill-auswahl` | `4494ad07782dc6b3282e93f5a0739e1a79a40036` | `38862a0` (K04-`main`) mit Merge K10 `6696f97` | 4 vor, 26 hinter | nein | **enthält K10 vollständig** (`6696f97` ist Vorfahr); zusätzlich automatische Auswahl `shared/skill-selection.ts`, Vorschau, Runner-Bindung, UI, Tests, Doku |
| `freebuff/j11-wissen-skills` | `c09d3320308586a7a92d068277926d8e86d15c89` | `f5790f0` (J10-Branchstand) | 5 vor, 78 hinter | nein | Austauschformat `shared/exchange.ts`, `core/exchange*.ts`, `core/memory.ts` (additiv), `ui/exchange.tsx`; J11b-Verdrahtung und Tests **nur als Patchbeilagen** |
| `claude/ob03-projektgedaechtnis` | `035cc2bbab0c1907b0013acd283bc6a27e625c0b` | `6a5b953` | 10 vor, 48 hinter | nein | `project-memory.mjs`, `project-memory-data.mjs`, Aufruf in `vault-sync.mjs`, Installationsskript, Tests, Doku |
| `freebuff/k11-upload-tmp` | – | – | – | – | **existiert auf GitHub nicht** (kein Ref, `git ls-remote` leer; auch in der geteilten lokalen Kopie kein Ref). Keine relevanten Änderungen vorhanden; der temporäre Upload-Branch wurde laut K11-Doku nach der Veröffentlichung gelöscht. Kein Branch wurde gelöscht. |

Weitere geprüfte Branches: `codex/k03-api`, `codex/k04-anthropic`, `codex/k05-kompatibel`, `claude/l03-arbeitsoberflaeche`, `claude/l11-bedienkomfort` sind vollständig in `main` enthalten (ahead 0 gegenüber `main`).

### Was in `main` bereits vorhanden ist

- Einfache Skill-Basis: `core/skills.ts`, `shared/skills.ts`, `shared/plan.ts` (`selectSkills`), `ui/skills.tsx`, drei Skills (`math`, `review`, `summary`), `tests/skills.test.ts`.
- Projektverwaltung mit J10-Manifest: `core/manifest.ts`, `shared/manifest.ts`, `ui/manifest.tsx`, `core/projects.ts` inklusive stabiler Projektkennung (`projects.stable`).
- Oberfläche und Anbieter aus K04/K05/L03/L11, einschließlich Anbieter `compatible` und Alerts.
- Vault-Abgleich `vault-sync.mjs`, `scripts-vault.mjs`, `install-vault-sync.ps1`.
- **Nicht** in `main`: K10-Skill-Bibliothek, K11-Auswahl, J11-Austausch, OB03-Projektgedächtnis.

### Überschneidungen der Branches untereinander

- K10 und K11: K11 baut direkt auf K10 auf und enthält dessen beide Commits. Eine getrennte Integration von K10 ist nicht nötig; K11 liefert K10 mit.
- K11 gegenüber `main` geänderte gemeinsame Dateien: `core/main.ts`, `core/preload.ts`, `shared/api.ts` sowie vier Verlaufsdateien unter `docs/agentenverlauf/Freebuff-2/` (`CHRONIK.md`, `INDEX.md`, `NEXUS-2.md`, `OFFENE-PUNKTE.md`). `core/main.ts` und `core/preload.ts` wurden beim Merge automatisch zusammengeführt; `shared/api.ts` und die vier Dokudateien kollidierten.
- J11 ändert keine Datei, die auch K11 oder `main` seit seinem Basispunkt geändert hat. Die fehlende J11b-Verdrahtung betrifft jedoch genau `core/main.ts`, `core/preload.ts`, `shared/api.ts`, `ui/skills.tsx`, `ui/library.tsx` und `ui/workspace.tsx` – also Dateien, die `main` (J10, L03, L11, K05) und teils K11 verändert haben.
- OB03 ändert nur `vault-sync.mjs` und `install-vault-sync.ps1` an Bestandsdateien; `main` hat beide seit OB03s Basispunkt nicht verändert. Keine Überschneidung mit K10/K11/J11.

### Zustand von J11 auf dem Branch

Der Branch enthält J11a (Austauschkern) und `ui/exchange.tsx`, aber **nicht** die J11b-Quelländerungen an `core/main.ts`, `core/preload.ts`, `shared/api.ts`, `ui/workspace.tsx`, `ui/library.tsx` und `ui/skills.tsx` sowie keine Tests (`tests/exchange*.test.ts` fehlen). Diese liegen laut `J11-SICHERUNG.md` nur in `j11b-code.patch.gz.b64.part0/1`. Der Patch wurde entpackt; SHA-256 `38589d555ffa24e444f969613585aae9f3dddb327277a527424d22e658d8575b` stimmt mit der Angabe überein. `git apply --check` gegen das heutige `main` scheitert für `core/main.ts` und `shared/api.ts`, weil sich der Kontext seitdem geändert hat; mit `git apply --3way` lassen sich alle Dateien anwenden, mit Konflikten in `core/main.ts`, `shared/api.ts`, `ui/skills.tsx` und `ui/workspace.tsx`. Der Branch allein baut nicht: `ui/exchange.tsx` ruft `Bridge`-Methoden auf, die ohne J11b fehlen.

## Phase B · Integrationsprüfung

### Testweise Kombination

- Arbeitsbaum: eigener lokaler Probe-Worktree (nicht Teil dieses Branches, nicht veröffentlicht), Branch `probe/skills-kombi`.
- Basis `main` `6ef8df2…`; Merge K11 `7886d1b`, Merge J11 `632320d`, Merge OB03 `92bf986`; danach J11b-Patch per `git apply --3way` angewendet und Konflikte zusammengeführt. Die Probe-Testdatei ist lokal und nicht committet.
- **Konflikte beim Merge der Branches:**
  - `shared/api.ts`: `main` erweitert `Bridge` um `ManifestApi` (J10), K11 um `SkillApi`. Gelöst durch beide Importe und `Bridge extends ProjectApi, ManifestApi, SkillApi`; mit J11 zusätzlich `ExchangeApi`.
  - `docs/agentenverlauf/Freebuff-2/CHRONIK.md`, `INDEX.md`, `NEXUS-2.md`, `OFFENE-PUNKTE.md`: add/add, weil `main` inzwischen eine eigene Fassung des Freebuff-2-Verlaufs hat. Lösung in der Probe: `main`-Fassung behalten; K11-Doku bleibt in ihren eigenen Add-Dateien.
  - Merge OB03 und Merge J11 (Branchstand) liefen ohne Konflikt.
- **Konflikte nach J11b-Patch:** `core/main.ts` (Importblock mit Alert/Notification aus L03/L11 und `lstatSync`; `runtime`-Block mit `SkillLibrary` aus K11 und `Exchange` aus J11), `shared/api.ts` (zusätzlich `ExchangeApi`), `ui/skills.tsx` (Buttons „Verwalten“ und „Austausch“, Dialoge, State), `ui/workspace.tsx` (Reiter `worktrees` und `exchange`). Alle additiv zusammengeführt; `core/main.ts` erzeugt `SkillLibrary` und `Exchange` nebeneinander.
- **Kompilierfehler durch K05 in `main`:** Der Anbieter `compatible` ist in `main` Teil von `Provider`, fehlte aber in der Anbieterliste von K10/K11. Dadurch schlug `tsc` fehl in `shared/skills.ts`, `shared/skill-selection.ts` und `ui/skill-library-utils.tsx`. Behebung in der Probe: `'compatible'` in `providerNames`, `providerList` und `providerLabels` („Kompatible API“) ergänzt. Ohne diese drei kleinen Änderungen ist K11 auf dem aktuellen `main` nicht baubar.
- **Weiterer Befund:** `ui/exchange.tsx` baut ohne J11b-Verdrahtung nicht (fehlende Bridge-Methoden). Mit Patch und Konfliktauflösung baut alles.
- **Stärkere Kopplung J11/K10:** In der J11-Verdrahtung liest `Exchange` den Skill-Katalog über `catalog(skillRoot)` (nur mitgelieferte Dateien). Eigene Skills aus `SkillLibrary` und importierte Skills erscheinen im Austauschinventar daher nicht. Empfehlung: bei der Integration `() => skillLibrary.runtime().skills` mit Änderungsdatum übergeben oder die Grenze ausdrücklich dokumentieren.
- **Projektverwaltung:** J11 nutzt `projects.stable` aus der bestehenden J10-Projektverwaltung. K11 nimmt Projektkontext in der Engine an, das Aufgabenformular liefert ihn aber nicht. Keine Schemaänderung in K10/K11/J11/OB03; `core/schema.ts` bleibt unberührt.

### Prüfung gegen K03, K04, K05, L03, L11 und Projektverwaltung

| Bereich | Befund |
|---|---|
| K03 API/Schlüssel | Kein Konflikt; in `main` enthalten; Skill-/Austauschmodule enthalten keine Schlüsselzugriffe. |
| K04 Anthropic | K11 merged `anthropic` in Anbieterlisten; kompatibel. |
| K05 kompatible APIs | `compatible` fehlte in K10/K11-Anbieterlisten → drei Typfehler; in der Probe behoben. `ui/skills.tsx`-Konflikt mit K05/L11 nur additiv. |
| L03 Arbeitsoberfläche | Kein Textkonflikt mit K11; J11-Patch kollidiert in `ui/workspace.tsx`/`ui/library.tsx`, additiv lösbar. |
| L11 Bedienkomfort | Kein Konflikt mit K10/K11; J11-Patch kollidiert in `ui/skills.tsx`, additiv lösbar. |
| Projektverwaltung/J10 | J11 nutzt Manifest-Kennung; OB03 unabhängig; K11-Projektbindung nur in der Engine, Aufgabenformular ohne Projektkontext. |

### Build und Tests der Kombination (Linux-Cloud, Node/Vitest)

- `npm ci --ignore-scripts` und `npm run build`: bestanden (nur bekannte Bundle-Hinweise zu lucide-react/Vite).
- Gezielte Tests `skill-selection`, `skill-library`, `skills`, `runner`, `project-memory`, `vault-sync`: 6 Dateien, 69/69 bestanden.
- Vollständiger Lauf `npx vitest run --testTimeout=60000`: **63 Dateien, 573 bestanden, 1 übersprungen (574)**, Exit 0. Übersprungen: bestehender plattformabhängiger Test in `tests/hostile-git.test.ts`.
- Eigene Probe `tests/zz-skills-integration-probe.test.ts`: **11/11 bestanden**.
- Oberfläche nicht in Electron ausgeführt (Linux-Cloud ohne Systembibliotheken/DISPLAY); keine visuelle Prüfung.

## Phase C · Funktions- und Kompatibilitätsmatrix

Alle Zeilen wurden mit künstlichen Daten und ohne Modellaufrufe geprüft; „Probe“ = `zz-skills-integration-probe.test.ts`, „Bestand“ = vorhandene Tests auf der Kombination.

| Funktion / Anforderung | Ergebnis | Nachweis | Grenze / Hinweis |
|---|---|---|---|
| Skills erstellen | bestanden | Probe 1, `skill-library.test.ts` | Eigene Skills nur im Profilordner, Dateirechte 0600 |
| Skills bearbeiten | bestanden | Probe 1 | Höhere Semver und passende Prüfsumme nötig; veraltete Bearbeitung wird abgewiesen |
| Skills auswählen | bestanden | Probe 1, `skill-selection.test.ts` 16/16 | Regelbasiert, deutschsprachig, deterministisch |
| Globale Skills | bestanden | Probe 2 | Ohne Scope global nutzbar |
| Projektbezogene Skills | bestanden | Probe 2 | Nur mit passendem Projektkontext; Aufgabenformular liefert ihn derzeit nicht |
| Verfügbarkeit je Anbieter | bestanden | Probe 3 | `anthropic`, `compatible`, offen für alle; unbekannter Anbieter führt zu `provider-unknown` |
| Berechtigungen | bestanden | Probe 4 | Rechte des Skills werden nur geprüft und angezeigt, nie erhöht |
| Projekttrennung | bestanden | Probe 4, 11 | Profile getrennt; J11-Paket mit fremder Projektkennung abgewiesen |
| Gelöschter Skill | bestanden | Probe 5 | Aus Laufzeitkatalog entfernt, als `rejected` gemeldet |
| Beschädigter Skill / Zustand | bestanden | Probe 5 | Beschädigte Datei wird abgewiesen; beschädigter `skill-state.json` wird gemeldet |
| Veraltete Vorschau nach Änderung | bestanden | Probe 6, `skill-selection.test.ts` | Runner verweigert mit „Skill geändert. Vorschau neu prüfen.“, kein Modellaufruf |
| Schutz vor fremden Anweisungen | bestanden | Probe 7, 10 | Manipulationsmuster werden ausgeschlossen; K10- und J11-Importe bleiben deaktiviert bzw. reine Daten |
| Kontextbegrenzung | bestanden | Probe 8 | Maximal 5 Skills, 8000 Zeichen; Zeichen/4 als Tokenschätzung |
| Verhalten ohne Internet | bestanden | Probe 11, Quelltextprüfung | Keine Netzaufrufe in Auswahl, Bibliothek, Austausch, Projektgedächtnis; `fetch` im Test gesperrt |
| Wissen austauschen (J11) | bestanden | Probe 7, 11 | Export ohne Rechte/Verweise/Zuordnung; Vorschau, Duplikat, Konflikt `keep`, frische Vorschau erzwungen; Prüfsummenfehler abgewiesen |
| Projektgedächtnis (OB03) | bestanden | `project-memory.test.ts` 15/15, `vault-sync.test.ts` 1/1 | Nur Windows-Erprobung laut OB03; hier Linux-Tests grün |
| Anbietername `compatible` (K05) | Fehler auf reinem Branchstand | `tsc` vor Korrektur | Muss bei Integration in drei Dateien ergänzt werden |

## Empfehlung zur Integrationsreihenfolge für Claude NEXUS 1

1. **Zuerst K11 mit K10** (`freebuff/k11-skill-auswahl`, `4494ad0…`). K11 enthält K10; K10 allein nicht integrieren.
   - In `shared/api.ts` `SkillApi` neben `ManifestApi` aufnehmen.
   - `'compatible'` in `shared/skills.ts` (`providerNames`), `ui/skill-library-utils.tsx` (`providerList`/`providerLabels`) ergänzen.
   - Die vier kollidierenden Freebuff-2-Verlaufsdateien aus `main` übernehmen; K11-Doku bleibt in den eigenen neuen Dateien.
   - Build und `tests/skill-selection.test.ts`, `tests/skill-library.test.ts`, `tests/runner.test.ts` prüfen.
2. **Danach J11** (`freebuff/j11-wissen-skills`, `c09d332…`).
   - J11b-Quellen und Tests zuerst aus den Patchbeilagen wiederherstellen (Patchbasis ist älter; `git apply --3way` nötig) oder den Patch auf den aktuellen Stand heben. Ohne J11b ist die Oberfläche unvollständig und der Branch baut nicht.
   - Konflikte in `core/main.ts`, `shared/api.ts`, `ui/skills.tsx`, `ui/workspace.tsx` additiv lösen: `Bridge extends ProjectApi, ManifestApi, SkillApi, ExchangeApi`; `SkillLibrary` und `Exchange` nebeneinander; beide Buttons und Reiter behalten.
   - Empfohlen: `Exchange` mit `skillLibrary.runtime()` verbinden, damit eigene Skills exportierbar sind; sonst bleibt das Inventar auf gebündelte Skills beschränkt.
   - `exchange-state.json` in `core/backup.ts` aufnehmen (offen aus J11) oder die Lücke freigeben; `tests/exchange*.test.ts` aus der Beilage ergänzen.
3. **OB03 unabhängig**, jederzeit möglich (`claude/ob03-projektgedaechtnis`, `035cc2b…`). Keine Konflikte; ändert nur `vault-sync.mjs` und Installationsskript. Nach Integration Vault-Abgleich auf Windows prüfen.
4. **Danach gemeinsame Restarbeiten** (nicht Teil dieser Vorbereitung): `core/backup.ts` um Skill-Dateien, Verlauf, `skill-state.json`, `exchange-state.json` erweitern; Projektkontext aus J10/J12 an `selectSkillsForTask`/`skillSelectionForStep` übergeben; `modelRequirements` mit der Modellfähigkeitsliste aus K08/K09/K13 verbinden; Sichtprüfung in Electron auf Windows/macOS.

## Offen und Risiken

- J11-Branch ist ohne Patchbeilage nicht lauffähig; die Beilage wurde hier nur in der lokalen Probe angewendet, nicht auf dem Originalbranch.
- Tests der Kombination sind lokale Probe; nichts davon ist in `main` oder auf einem Originalbranch.
- Keine echten Modellaufrufe; keine Prüfung der Oberfläche in Electron.
- OB03 nur unter Linux getestet; Windows-Aufgabe und Obsidian-Darstellung bleiben beim Projektinhaber.
- Bekannte fachliche Grenzen von K11 (lexikalische Erkennung, feste zwölf Kategorien, Zeichenbudget, keine semantische Widerspruchsprüfung) bleiben bestehen und sind nicht durch diese Prüfung behoben.

## Nachweise

- Geprüfte Remote-Commits: `main` `6ef8df2…`, K10 `6696f97…`, K11 `4494ad0…`, J11 `c09d332…`, OB03 `035cc2b…`; `freebuff/k11-upload-tmp` nicht vorhanden.
- J11b-Patch entpackt: SHA-256 `38589d555ffa24e444f969613585aae9f3dddb327277a527424d22e658d8575b`.
- Lokale Probe-Worktree-Commits: `7886d1b` (K11+main), `632320d` (J11), `92bf986` (OB03); Arbeitsstand mit J11b-Patch und Probe-Test nicht committet.
- Kein Push auf fremde Branches, kein Löschen von Branches, kein Force-Push.
