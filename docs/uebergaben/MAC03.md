# MAC03 · L11 Mac-Bedienung und Barrierefreiheit

Branch: `freebuff/mac03-bedienung` · Ausgangspunkt: `751d0c0` (origin/main, Merge PR #16)
Vorschlag für den Status: teilweise · Prüfungen der Bedienung, Barrierefreiheit, Fokusführung und Darstellung sind ergänzt und drei Fokusfehler behoben. Echte macOS-Prüfung und VoiceOver stehen aus, weil die Sitzung unter Windows lief.
Bereit zur Integration: ja, Stand des Remote-Commits unten.

## Umgebung

| Punkt | Wert |
|---|---|
| Sitzung | Windows 11, Git Bash (MINGW64_NT-10.0), x86_64 |
| macOS | In dieser Sitzung nicht verfügbar (`sw_vers` fehlt). Alle Läufe sind Windows-Läufe. Die Mac-Prüfung im Oberflächentest nutzt **Emulation** (`navigator.platform = "MacIntel"`), keine echte Mac-Plattform. |
| Arbeitskopie | eigener Klon `nexus-mac03`, eigenes `node_modules` (`npm ci`), temporäre Testprofile unter `%TEMP%` |
| Node | v26.15.1, vitest 5.1.2, Playwright 1.66.1 mit Electron |
| Remote-Branches | `freebuff/mac03-bedienung` vor Beginn nicht vorhanden, von `origin/main` neu angelegt |
| Offene Pull Requests | nur PR #17 (L05b, `claude/l05b-integration`). Kein L11- oder Mac-Bedienungsbranch offen. |

L11 ist in FREEBUFF.md als „teilweise“ geführt, unter Windows mit `tests/comfort-ui.mjs` geprüft, [Übergabe L11](L11.md). Offen laut Aufgabenliste: App-Icon, Bedienung auf macOS, Vorleseprogramm. Dieser Auftrag deckt „Bedienung auf macOS“ als Prüfung mit Emulation ab; nichts davon war bereits erledigt.

## Änderungen für den Nutzer

- Nach dem Öffnen der Einstellungen steht der Fokus auf der gewählten Registerkarte. Das gilt auch, wenn ein Thema über die Suche geöffnet wird.
- In der Registerkartenliste der Einstellungen springen Pos1 und Ende zur ersten und letzten Registerkarte.
- Schließt man die Hilfe mit ihrer Schließen-Schaltfläche, kehrt der Fokus zur auslösenden Schaltfläche zurück. Ebenso kehrt der Fokus nach der Auswahl eines Treffers in der Suche zurück.
- Neue Tests prüfen die Mac-Anzeige (Cmd statt Strg), die Wirkung mit Command, die Tastaturführung, Kontraste, Fokus, Schriftgröße, reduzierte Bewegung und den Accessibility Tree.

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | 1 · Kürzel und Mac-Anzeige | `tests/comfort-mac.test.ts`: Anzeige und Wirkung aller 21 Kürzel mit Mac-Parametern. Im Oberflächentest: alle Anzeigen mit `navigator.platform = MacIntel` gelesen, 14 Kürzel mit Meta tatsächlich ausgelöst, Control wirkungslos. | siehe Remote |
| 01.01.2027 | 2 · Tastaturführung | Einstellungen: Fokus beim Öffnen, Pfeiltasten, Pos1/Ende, Tab/Shift+Tab, sichtbarer Fokus. Suche: Fokus im Feld, Pfeiltasten, Tab bleibt im Dialog, Escape. Hilfe: Tab bleibt im Dialog, Escape und Schließen-Schaltfläche. Texteingabe löst keine Befehle aus. | siehe Remote |
| 01.01.2027 | 3 · Darstellung | 930×660 und 1440×900, dunkel und hell: kein Überlauf, keine abgeschnittenen Beschriftungen, Kontrast ≥ 4,5 : 1, sichtbarer Fokus. Schrift 140 % im kleinsten Fenster. Reduzierte Bewegung per Emulation und per App-Einstellung. | siehe Remote |
| 01.01.2027 | 4 · Accessibility Tree | `Accessibility.getFullAXTree` über CDP: Namen und Rollen der Schaltflächen, Registerkarten, Dialoge und Felder; keine unbenannten Schaltflächen, Felder oder Registerkarten. | siehe Remote |
| 01.01.2027 | 5 · Fehlerbehebung und Übergabe | Drei Fokusfehler in `ui/settings.tsx`, `ui/help.tsx` und `ui/finder.tsx` behoben, Regressionstests in `tests/comfort-mac-ui.mjs`, Build und Gesamttests grün. | siehe Remote |

## Testmatrix

Plattform der Sitzung: Windows. „Mac“ heißt emuliert über `navigator.platform`, nicht echte Hardware.

| Prüfung | Windows (Sitzung) | Mac (emuliert) | echtes macOS |
|---|---|---|---|
| Anzeige aller 21 Kürzel in den Einstellungen | Strg, `tests/comfort-mac.test.ts` + `comfort-mac-ui.mjs` | Cmd, `tests/comfort-mac.test.ts` + `comfort-mac-ui.mjs` | offen |
| Wirkung von Command bzw. Strg | Strg löst aus | Meta löst aus: Einstellungen, Suche, Hilfe, Ansichten, neuer Auftrag, Seitenleiste; Control löst nicht aus | offen |
| Notstopp Kürzel | Anzeige Strg+Umschalt+X, Wirkung über Eingabekanal von Electron geprüft | Anzeige Cmd+Umschalt+X, Wirkung mit Meta+Umschalt über `webContents.sendInputEvent` geprüft | offen |
| Fokus beim Öffnen der Einstellungen | auf der gewählten Registerkarte | auf der gewählten Registerkarte | offen |
| Pfeiltasten, Pos1, Ende in der Registerkartenliste | geprüft | nicht getrennt (gleicher Code) | offen |
| Tab und Shift+Tab in Einstellungen, Suche, Hilfe | Fokus bleibt im Dialog, in den Einstellungen im Bereich, sichtbare Umrandung | nicht getrennt | offen |
| Escape und Rückkehr zum Auslöser | Hilfe und Suche kehren zur Schaltfläche zurück | nicht getrennt | offen |
| Schließen der Hilfe über die Schaltfläche | Fokus kehrt zurück (vorher verloren) | nicht getrennt | offen |
| Texteingabe löst keine Befehle aus | geprüft mit Buchstaben der Kürzel, Umlauten, Strg+A | nicht getrennt | offen |
| Kontraste dunkel und hell | geprüft bei 930×660 und 1440×900 | — | offen |
| Abgeschnittene Beschriftungen | keine bei beiden Größen und 140 % Schrift | — | offen |
| Reduzierte Bewegung | `prefers-reduced-motion` emuliert und App-Schalter | — | offen |
| Accessibility Tree | Rollen und Namen über CDP geprüft | Kopfzeile mit Cmd+Anzeige | offen |
| VoiceOver | nicht verfügbar | nicht verfügbar | **nicht durchgeführt** |

VoiceOver wurde nicht beobachtet und gilt nicht als geprüft. Die Prüfung über den Accessibility Tree ist keine Vorleseprogramm-Prüfung.

## Entscheidungen

1. **Eigene Mac-Testdateien.** `tests/comfort-mac.test.ts` und `tests/comfort-mac-ui.mjs` ergänzen die vorhandenen Tests, ohne `tests/comfort.test.ts` oder `tests/comfort-ui.mjs` zu ändern. Der Auftrag verlangt eine separate Mac-Testdatei.
2. **Fokuswiederherstellung in der Komponente.** Hilfe und Suche merken sich beim Öffnen das auslösende Element und setzen den Fokus beim Entfernen zurück. Grund: Nach Escape stellt der Browser den Fokus selbst zurück; beim Schließen über die Schaltfläche oder nach einer Trefferauswahl wird der Dialog aus der Seite entfernt, und der Fokus fiel an `body`. Verworfen: Fokusführung in `ui/app.tsx`, weil diese Datei auch Navigation und andere Bereiche enthält.
3. **Fokus der Einstellungen folgt dem Thema.** Der Effekt hängt an der gewählten Registerkarte. So landet der Fokus auch dann auf der Registerkarte, wenn die Einstellungen schon offen sind und ein Thema über die Suche gewählt wird. Klicks und Pfeiltasten lassen den Fokus in Ruhe, weil er dann schon in der Liste steht.
4. **Pos1 und Ende ergänzt.** Übliche Tastaturbedienung einer Registerkartenliste; kleine Ergänzung in `ui/settings.tsx`, kein Umbau.
5. **Notstopp im Test über den Eingabekanal von Electron.** Tastendrücke von Playwright erreichen `before-input-event` nicht (im Hauptprozess gemessen: keine Ereignisse). `webContents.sendInputEvent` erreicht es mit `meta` und `shift`. Der Hauptprozess prüft `input.control || input.meta` (gelesen in `core/main.ts`, nicht geändert).
6. **Mac-Plattform emuliert.** `navigator.platform` wird vor dem Laden auf `MacIntel` gesetzt. Damit laden `ui/shortcuts.ts` und alle Anzeigen den Mac-Zweig. Die Hauptprozess-Prüfung für den Notstopp nutzt `input.meta` und ist davon unabhängig.

## Fehlgeschlagene Wege

- Erste Fassung des Oberflächentests wartete nach Escape auf `getByRole('dialog').waitFor({state:'detached'})` und drückte sofort Enter. Playwright meldete den Dialog schon entfernt, während React ihn noch nicht ausgehängt hatte; der Fokus lag schon auf der Schaltfläche, das erneute Öffnen wurde aber vom nachlaufenden Schließen überschrieben. Jetzt wartet der Test zusätzlich auf das Entfernen aus dem DOM. Kein Fehler der App: Ein Mensch drückt nicht in derselben Millisekunde erneut.
- `page.getByRole('option')` traf auch die versteckten Optionen des Auswahlfelds „Suchbereich“. Der Test liest jetzt `#finderRows [role=option]`.
- `page.accessibility` gibt es in Playwright 1.66 nicht mehr. Der Accessibility Tree kommt über die CDP-Sitzung der Seite (`Accessibility.getFullAXTree`).
- Ein erster Lauf von `npm test` meldete einen Zeitüberschreitung in `tests/clone.test.ts` (J07, 5-Sekunden-Grenze) unter Last. Allein und im zweiten Gesamtlauf bestand die Datei (1521 ms). Keine Änderung an dieser Datei, kein Zusammenhang mit L11.

## Fehler und Lösungen

1. **Symptom:** Nach Klick oder Enter auf „Hilfe schließen“ lag der Fokus auf `body`.
   **Ursache:** Der Dialog wurde durch Zustandswechsel entfernt, nicht durch `close()` geschlossen. Die native Fokuswiederherstellung lief nicht.
   **Lösung:** `ui/help.tsx` merkt sich das auslösende Element und fokussiert es beim Entfernen, sofern es noch im Dokument ist.
   **Test:** `tests/comfort-mac-ui.mjs`, Abschnitt Hilfe („Rückkehr zum Auslöser nach Schließen“).
2. **Symptom:** Nach Auswahl eines Treffers in der Suche ging der Fokus verloren.
   **Ursache:** gleiche Ursache in `ui/finder.tsx`.
   **Lösung:** gleiches Muster in `ui/finder.tsx`.
   **Test:** Abschnitt Suche (Escape und Trefferauswahl); die Rückkehr nach Escape prüft der Test vorher und nachher.
3. **Symptom:** Nach Strg+, (bzw. Cmd+,) stand der Fokus auf `body`; die Pfeiltasten der Registerkartenliste wirkten erst nach einem Tab.
   **Ursache:** Die Einstellungen setzten den Fokus nie in die Liste. Zusätzlich blieb der Fokus außerhalb, wenn ein Thema über die Suche gewählt wurde, während die Einstellungen schon offen waren.
   **Lösung:** Effekt in `ui/settings.tsx`, der den Fokus auf die gewählte Registerkarte setzt, wenn er nicht schon in der Liste steht; zusätzlich Pos1 und Ende.
   **Test:** Abschnitt Einstellungen und „Einstellung über die Suche öffnen“.

## Gemeinsame Änderungen

Keine. Geändert wurden nur L11-Komponenten (`ui/settings.tsx`, `ui/help.tsx`, `ui/finder.tsx`) und neue Testdateien. Startseite, Logo, globale App-Navigation in `ui/app.tsx`, Graph und Wissensansicht blieben unberührt. Keine neuen Abhängigkeiten, kein Schema, kein IPC, keine Workflows.

## Sicherheit

Keine neuen Kanäle, Rechte oder Grenzen. Keine Änderung an `core/main.ts`. Hinweis: Der Notstopp im Hauptprozess nimmt weiterhin sowohl Strg als auch Cmd mit Umschalt an; das ist auf beiden Plattformen gewollt und wurde nicht geändert. Die Tests nutzen ausschließlich temporäre Profile und rufen kein Modell auf.

## Tests

Alle Befehle im eigenen Arbeitsordner `nexus-mac03`.

| Befehl | Plattform | Ergebnis |
|---|---|---|
| `npx vitest run tests/comfort-mac.test.ts tests/comfort.test.ts` | Windows x86_64 | 18 bestanden |
| `npm run build` | Windows x86_64 | grün |
| `npm test` | Windows x86_64 | 77 Dateien, 687 bestanden, 0 Fehler (erster Lauf mit einer Zeitüberschreitung in `clone.test.ts` unter Last, zweiter Lauf grün, Datei allein grün) |
| `node tests/comfort-ui.mjs` | Windows x86_64 | grün, „Bedienkomfort OK“ |
| `node tests/memory-ui.mjs` | Windows x86_64 | grün |
| `node tests/comfort-mac-ui.mjs` | Windows x86_64 | grün, „Mac-Bedienung OK · Plattform der Sitzung: Win32“ |
| macOS, alle Oberflächentests | macOS arm64/x64 | **nicht ausgeführt**, nicht verfügbar |

Hinweis: Der erste Lauf von `tests/comfort-ui.mjs` lud das Electron-Programm der Entwicklungsabhängigkeit. Keine Modell-Downloads, keine KI-Aufrufe.

Reproduzierbare Mac-Testschritte (eigene Arbeitskopie, eigenes `node_modules`, temporäres Profil):

```sh
uname -s && uname -m && sw_vers
git clone https://github.com/umutlocke/NEXUS.git nexus-mac03
cd nexus-mac03
git fetch origin && git switch freebuff/mac03-bedienung
npm ci
npm run build
npm test
node tests/comfort-ui.mjs
node tests/comfort-mac-ui.mjs
```

Erwartung auf macOS: gleiche Ergebnisse, zusätzlich läuft der erste Abschnitt von `tests/comfort-mac-ui.mjs` dann ohne Emulation (`navigator.platform` ist `MacIntel`), und der Test meldet die Plattform der Sitzung. Zu prüfen ist außerdem die echte Tastatur mit Command (linke und rechte Command-Taste), die Anzeige `Cmd` und die Bedienung mit VoiceOver.

## Offen

- **Echte macOS-Prüfung:** nicht ausgeführt. Emulation deckt Anzeige und Tastencode-Zuordnung ab, nicht das Betriebssystem (Menüleiste, Systemkürzel, Tastaturlayout).
- **VoiceOver:** nicht durchgeführt. Der Accessibility Tree ist geprüft, nicht die Ausgabe des Vorleseprogramms.
- **App-Icon:** bleibt offen, wie in L11 beschrieben, nicht Teil dieses Auftrags.
- **Escape in den Einstellungen:** Die Einstellungen sind eine Seite, kein Dialog. Escape tut dort nichts. Ob Escape zu einer vorherigen Ansicht zurückführen soll, gehört zu `ui/app.tsx` (globale Navigation) und wurde nicht geändert.
- **Globale Kürzel in Textfeldern:** Einzelne Kürzel mit einem Modifikator (Strg+B, Strg+J, Strg+K, Strg+N, Strg+Umschalt+…) wirken auch dann, wenn der Fokus in einem Textfeld steht. Das ist beabsichtigt und durch `tests/comfort-ui.mjs` belegt; reine Texteingabe löst nichts aus. Eine Einschränkung auf Modifikator-Kürzel nur außerhalb von Textfeldern wäre eine Änderung an `ui/app.tsx` und wurde nicht vorgenommen.
- **Laufzeitflackern unter Last:** `tests/clone.test.ts` (J07) überschritt im ersten Gesamtlauf die 5-Sekunden-Grenze. Kein Bezug zu L11; zur Beobachtung bei Claude 1.1 notiert.

## Übergaben

**An Claude 1 (Integration):**
- Geänderte Dateien: `ui/settings.tsx`, `ui/help.tsx`, `ui/finder.tsx`, neu `tests/comfort-mac.test.ts`, `tests/comfort-mac-ui.mjs`, diese Übergabe. Kein Konflikt mit den in der Koordination genannten L11-Berührungspunkten (`ui/app.tsx` wurde nicht geändert).
- Bitte die bestehende L11-Übergabe nicht überschreiben; dieser Bericht ergänzt sie für die Mac-Bedienung.
- Wunsch für FREEBUFF.md: L11 bleibt „teilweise“; „Bedienung auf macOS“ ist mit Emulation geprüft, echte Mac-Prüfung und VoiceOver bleiben offen.

**An Claude 1.1 (Updates und Releases):**
- Keine Änderungen an `package.json` oder Skripten. Der neue Oberflächentest wird wie die anderen mit `node tests/comfort-mac-ui.mjs` nach einem Build ausgeführt und ruft kein Modell auf.
- Hinweis zur Beobachtung: `tests/clone.test.ts` kann unter paralleler Last die 5-Sekunden-Grenze überschreiten.

**An die Zuständigen von App-Navigation, Startseite, Graph und Wissensansicht:**
- Keine Änderungen an deren Dateien. Die Prüfung „Fokus kehrt zum Auslöser zurück“ gilt jetzt auch für Trefferauswahl in der Suche; die Hilfe gibt den Fokus an die auslösende Schaltfläche zurück.
