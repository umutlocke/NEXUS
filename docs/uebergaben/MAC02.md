# MAC02 · L09 Wissen und Zugriffsrechte

Branch: `freebuff/mac02-wissen` · Ausgangspunkt: `751d0c0` (origin/main, Merge PR #16)
Vorschlag für den Status: teilweise · Prüfmatrix, Unicode-Fehler und Tests fertig; die Abnahme „Entzogene Rechte gelten auch für Suche, Graph, Vorschau und Export“ ist zentral offen (siehe Offen).
Bereit zur Integration: ja für die enthaltenen Änderungen, Stand siehe Remote-Commit unten. Die vier Lückentests schlagen absichtlich fehl und müssen bei der Integration so bleiben, bis die zentrale Prüfung ergänzt ist.

## Umgebung

| Punkt | Wert |
|---|---|
| Sitzung | Windows 11, Git Bash (MINGW64_NT-10.0), x86_64 |
| macOS | In dieser Sitzung nicht verfügbar (`sw_vers` fehlt). Alle Ergebnisse gelten für Windows und sind von macOS getrennt auszuweisen. |
| Arbeitskopie | eigener Klon `nexus-mac02` mit eigenem `node_modules` (`npm ci`) |
| Testprofil | temporäre Ordner über `mkdtemp(join(tmpdir(), 'nexus-memory-access-'))`, keine echten Profile oder privaten Notizen |
| Node | v26.15.1, vitest 5.1.2, Electron über Playwright |
| Remote-Branches | `freebuff/mac02-wissen` vor Beginn nicht vorhanden, von `origin/main` neu angelegt |
| Offene Pull Requests | nur PR #17 (L05b, `claude/l05b-integration`). Kein L09-Branch und kein L09-PR vorhanden. |

## Änderungen für den Nutzer

- Die Wissenssuche findet Einträge jetzt auch dann, wenn Umlaute in der Eingabe zerlegt eingegeben oder eingefügt werden (NFD, zum Beispiel aus macOS-Kopien). Vorher blieben solche Suchbegriffe ohne Treffer.
- Neue Tests prüfen zwei Rollen mit zwei getrennten Wissensbereichen, Entzug einer Freigabe, offene Ansichten, Neustart, Löschen, Versionswechsel, Umlaute und Tags. Vier davon halten offene Lücken der zentralen Rechteprüfung fest.

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | 1 · Testprofil und Matrix | `tests/memory-access.test.ts` mit zwei Rollen (Positionen Planung/Architektur), zwei Wissensbereichen und künstlichen Suchbegriffen `Zahnradquarz`, `Mondfalter`, `Quellstein`; Matrix unten | siehe Remote |
| 01.01.2027 | 2 · Suche, Vorschau, Links, Versionen | Verhalten je Aktion geprüft; nicht unterstützte Bereichsgrenzen markiert (Tabelle „Testmatrix“) | siehe Remote |
| 01.01.2027 | 3 · Entzug und Neustart | Kontext, Auswahl, alte Fassung und Neustart gesperrt; Titel bleibt in Bibliothek, Suche, Graph und Export sichtbar (Lücke) | siehe Remote |
| 01.01.2027 | 4 · Unicode, Tags, Löschen, Versionen | Fehler bei zerlegter Eingabe gefunden und behoben; Tests für NFC/NFD, Tag-Suche, Löschen aller Fassungen, Versionswechsel ergänzt; Oberflächentest `tests/memory-access-ui.mjs` | siehe Remote |
| 01.01.2027 | 5 · Übergabe | Build und Gesamttests grün, Übergabe an Claude 1 für die zentrale Rechteprüfung | siehe Remote |

## Testmatrix

Isoliertes Profil, zwei Rollen: Alpha (Position Planung, Anbieter codex) und Beta (Position Architektur, Anbieter claude). Zwei Wissensbereiche: Notiz A (`scope: Position`, Besitzer Planung, Freigabe Alpha, Begriff `Zahnradquarz`), Notiz B (`scope: Position`, Besitzer Architektur, Freigabe Beta, Begriff `Mondfalter`). Die Bibliothek (`notes`, `read-note`, Oberfläche „Wissen“) gehört dem Benutzer; die Rollengrenze greift heute nur beim Kontext für Profile.

| Aktion | Alpha mit Freigabe | Alpha ohne Freigabe oder fremder Bereich | Nachweis |
|---|---|---|---|
| Suche in der Bibliothek (`notes({query})`) | Treffer | Treffer bleibt sichtbar · **Bereichsgrenze nicht unterstützt** | `findet über die Suche …`, Lücke 1 |
| Vorschau aktueller Stand (`read-note`) | lesbar | lesbar, keine Profilprüfung · **Bereichsgrenze nicht unterstützt** | `zeigt Vorschau und Versionswechsel …`, Lücke 2 |
| Vorschau älterer Fassungen (`read-note` mit Version) | lesbar | alte Fassung liefert weiter die alten Freigaben · **Lücke** | Lücke 2 |
| Verknüpfungen und Graph | sichtbarer Titel erscheint, kein Inhalt, kein Suchbegriff, keine Kurzfassung | Titel bleibt nach Entzug sichtbar (nur `visible` zählt) · **Lücke** | `verknüpft Bereiche …`, Lücke 3 |
| Versionswechsel | alte und neue Fassung lesbar, veralteter Schreibstand abgewiesen | Kontextverweis auf alte Fassung abgewiesen (`geändert`) | `zeigt Vorschau und Versionswechsel …` |
| Kontext an ein Profil (`context`) | zulässig | gesperrt, auch nach Neustart | `trennt zwei Rollen …`, `entzieht …` |
| Auswahl „Wissen wählen“ | wählbar | neu geöffnet nicht gelistet; **offene Auswahl zeigt den Titel bis zum Neuladen** | `tests/memory-access-ui.mjs` |
| Export (`export-notes`) | exportierbar | ohne Rollen- oder Freigabeprüfung exportierbar · **Lücke** | Lücke 4 |
| Tag-Suche über Volltext | `Quarz`, `#Quarz`, `quarz` treffen | — | `filtert nach Tags …` |
| Eigener Tag- oder Bereichsfilter | **nicht unterstützt** (`lookup` ist ein strictObject, `tag`/`scope` werden abgewiesen; der Bereichsfilter der Oberfläche wirkt nur auf den geladenen Zeilen) | — | `filtert nach Tags …` |
| Löschen (`edit` delete) | entfernt alle Fassungen, Indexeintrag und Rückverweise | — | `löscht einen Eintrag …` |

## Entscheidungen

1. **Suchnormalisierung in `core/memory.ts` statt im Index.** Zerlegte Eingaben scheiterten an der Worttrennung `/[\p{L}\p{N}]+/gu`, weil das Trema (`\p{Mn}`) nicht dazugehört. Die Eingabe wird für die Suche nach NFC normalisiert. Gespeicherte Texte bleiben unverändert; SQLite `unicode61 remove_diacritics 2` behandelt NFD- und NFC-Text gleich, wie die Tests mit zerlegt gespeichertem Inhalt zeigen. Verworfen: gespeicherte Texte beim Import umschreiben (ändert Nutzerdaten ohne Not) und ein zweiter Index (Schema).
2. **Lücken als `it.fails`.** Die vier Befunde zur Rechteprüfung sind reproduzierbare Tests, die heute fehlschlagen. Ergänzt Claude 1 die Prüfung, meldet Vitest sie als unerwartet bestanden; dann wird die Erwartung auf den neuen Stand umgestellt. So bleibt die Abnahme sichtbar und der Test wird nicht stillschweigend grün.
3. **Bereichsgrenze nur beim Kontext, nicht in der Bibliothek.** Die Bibliothek ist der eigene Bestand des Benutzers. Eine Rollenansicht bräuchte einen Parameter `viewer` in `shared/memory.ts lookup`, `shared/api.ts` und `core/main.ts`; das sind gemeinsame Schnittstellen und wird hier nicht geändert.
4. **Eigener Oberflächentest statt Änderung an `tests/memory-ui.mjs`.** Der bestehende Test bleibt unverändert, damit Integrationen ihn unverändert weiterlaufen lassen können.

## Fehlgeschlagene Wege

- Erste Fassung von `tests/memory-access-ui.mjs` wählte Positionen über die Reihenfolge der Snapshot-Liste aus. Die Reihenfolge ist nicht die Anlagereihenfolge; jetzt wird nach Namen gesucht.
- Der Oberflächentest las `TERM_A` in einem Browser-Prädikat, wo die Variable nicht existiert. Jetzt wird der Text als Argument übergeben.
- Warten auf `count() === 1` direkt nach einer Suche war ein Zeitrennen mit der 120-ms-Verzögerung der Suche. Jetzt wartet der Test auf die genaue Zeilenzahl.

## Fehler und Lösungen

- **Symptom:** Suche mit zerlegtem Umlaut (NFD) liefert 0 Treffer, dieselbe Eingabe in NFC 1 Treffer.
  **Ursache:** Worttrennung in `Memory.list` verwarf die kombinierenden Trema-Zeichen.
  **Lösung:** `query.normalize('NFC')` vor der Worttrennung.
  **Test:** `behandelt Umlaute in zerlegter und zusammengesetzter Eingabe gleich` (prüft auch zerlegt gespeicherten Inhalt und die Injektionsabwehr `" OR *`).

## Gemeinsame Änderungen

Keine an Schema, IPC, Sicherheit, Abhängigkeiten oder gemeinsamen Oberflächendateien. Geändert wurden nur `core/memory.ts` (Wissenskomponente) und die Tests. Für die zentrale Rechteprüfung sind die folgenden Punkte an Claude 1 übergeben.

## Sicherheit

Keine neuen Kanäle, Rechte oder Grenzen. Befunde für die Abnahme von L09, alle mit Test belegt:

1. **Suche ohne Profilbezug.** `notes` (`core/memory.ts list`, `core/main.ts`) nimmt kein anfragendes Profil entgegen. Nach Entzug der letzten Freigabe liefert `notes({query})` Titel, Tags, Bereich, Besitzer und Freigabenzahl weiter.
2. **Vorschau ohne Profilprüfung, alte Freigaben bleiben im Inhalt.** `read-note` (`read`) prüft keine Rechte. Jede Fassung speichert ihre damaligen `grants`; `read(id, 1)` liefert die inzwischen entzogene Freigabe zurück. Der Kontextpfad ist davon nicht betroffen: `context()` prüft Version, Freigaben und Bereich erneut und lehnt alte Fassungen ab.
3. **Graph hängt nur an `visible`.** Nach Entzug bleibt ein sichtbarer Eintrag mit Titel im Graphen. Titel sind der ausdrückliche Zweck von `visible`; die Abnahme „entzogene Rechte gelten auch für den Graphen“ ist damit nicht erfüllt. Vorschlag: `visible` beim Entzug der letzten Freigabe zurücksetzen oder Sichtbarkeit an eine aktive Freigabe binden.
4. **Export ohne Rollenprüfung.** `export-notes` exportiert jede angeforderte aktuelle Fassung. Die Bestätigung der Oberfläche nennt die Zahl der angezeigten Einträge; die Auswahl kommt aus der Bibliothek.
5. **Offene Auswahlansicht.** Die Liste in „Wissen wählen“ wird beim Öffnen geladen und bleibt offen stehen. Ein Versand wird trotzdem abgewiesen, weil `context()` neu prüft (bestehender Test in `tests/memory.test.ts`). Die Ansicht zeigt den Titel bis zum Schließen und erneuten Öffnen.

## Tests

Alle Befehle im eigenen Arbeitsordner `nexus-mac02`.

| Befehl | Plattform | Ergebnis |
|---|---|---|
| `npx vitest run tests/memory.test.ts tests/memory-access.test.ts` | Windows x86_64 | 17 bestanden, 4 als Lücke erwartet fehlgeschlagen |
| `npm run build` | Windows x86_64 | grün |
| `npm test` | Windows x86_64 | 77 Dateien, 690 bestanden, 4 erwartet fehlgeschlagen, 0 Fehler |
| `node tests/memory-ui.mjs` (nach Build) | Windows x86_64 | grün, „Memory UI OK“ |
| `node tests/memory-access-ui.mjs` (nach Build, „Memory access UI OK“) | Windows x86_64 | grün |
| macOS (alle fünf) | macOS arm64/x64 | **nicht ausgeführt**, in dieser Sitzung nicht verfügbar |

Hinweis: Der erste Lauf von `tests/memory-ui.mjs` lud das Electron-Programm der Entwicklungsabhängigkeit herunter (Playwright). Keine Modell-Downloads, keine KI-Aufrufe, kein Netzwerk in den Tests selbst.

Reproduzierbare Mac-Testschritte (in einer eigenen Arbeitskopie mit eigenem `node_modules`, nicht im gemeinsamen Ordner):

```sh
uname -s && uname -m && sw_vers
git clone https://github.com/umutlocke/NEXUS.git nexus-mac02
cd nexus-mac02
git fetch origin && git switch freebuff/mac02-wissen
npm ci
npm run build
npx vitest run tests/memory.test.ts tests/memory-access.test.ts
node tests/memory-ui.mjs
node tests/memory-access-ui.mjs
npm test
```

Erwartung auf macOS: gleiche Ergebnisse. Besonders zu prüfen: Umlaute in NFD sind auf macOS die übliche Eingabeform; `tests/memory-access.test.ts` deckt sie ab. Der Oberflächentest nutzt ein temporäres Profil unter `$TMPDIR`.

## Offen

- Zentrale Rechteprüfung für Suche, Vorschau, Graph und Export (Lücken 1 bis 4) mit Claude 1 abstimmen.
- Rollenbezogene Bibliotheksansicht und eigener Tag-Filter: brauchen `viewer`/`tag` im Lookup-Schema und im IPC-Vertrag.
- Projektbindung von Wissen (`scope: Projekt` ohne Projektkennung) ist weiterhin offen; das Schema kennt keinen Projektbezug.
- Lokale Embeddings (OB04) bleiben ausdrücklich aus.
- macOS-Lauf steht aus; die Schritte stehen oben.

## Übergaben

**An Claude 1 (Integration, zentrale Rechteprüfung):**

1. Reproduzierbare Tests für die Abnahme von L09 liegen in `tests/memory-access.test.ts`, Namen beginnen mit „Lücke L09“. Sie schlagen absichtlich fehl. Bitte nicht entfernen und nicht auf „bestanden“ umstellen, bevor die Prüfung ergänzt ist.
2. Vorgeschlagene Änderungen, alle in gemeinsamen Schnittstellen und daher nicht von mir ausgeführt:
   - `shared/memory.ts`: `lookup` um optionales `viewer: z.uuid().optional()` und optionalen Tag-Filter erweitern (strictObject bleibt).
   - `core/memory.ts list`: bei gesetztem `viewer` nur Einträge mit `grants.includes(viewer)` und `inScope`, bei fehlendem `viewer` unverändert (Bibliothek des Besitzers).
   - `core/memory.ts read`: optionales `viewer` prüfen; alte Fassungen ohne die aktuellen Freigaben ausliefern oder die Freigaben aus älteren Fassungen entfernen (`store` legt `grants` in jeder Fassung ab).
   - `core/graph.ts`: sichtbare Wissensknoten an eine aktive Freigabe binden oder `visible` beim Entzug der letzten Freigabe zurücksetzen.
   - `export-notes`: `viewer` oder eine ausdrückliche Bestätigung der Rollenauswahl.
3. `core/main.ts` und `core/preload.ts` müssen den neuen Parameter durchreichen; deshalb hier nur Vorschlag.
4. Einordnung: Die vier Lücken sind keine Regressionen. Sie beschreiben die bestehende Grenze zwischen Benutzerbibliothek und Profilkontext. Die Wissensübergabe an Modelle ist geprüft und dicht.
5. Empfehlung für die Statuszeile in FREEBUFF.md: L09 bleibt „offen“ oder „teilweise“, bis die Lücken 1 bis 4 entschieden sind.

**An Claude 1.1 (Updates und Releases):** keine Abhängigkeiten, keine geänderten Skripte in `package.json`; die neuen Tests laufen über `npm test` und `node tests/memory-access-ui.mjs`.
