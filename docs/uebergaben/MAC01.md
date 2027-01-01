# MAC01 · L08 Graph und Replay

Branch: `freebuff/mac01-graph` · Ausgangspunkt: 751d0c0 (`origin/main`)
Vorschlag für den Status: teilweise. Graphkomponenten unter Windows geprüft, macOS und echte Retina-Prüfung stehen aus.
Bereit zur Integration: ja, Stand 43f95da (Code und Tests); diese Übergabe folgt im nächsten Commit.

## Änderungen für den Nutzer

- Filter im Graphen halten Auswahl und Detailansicht zusammen. Verschwindet der ausgewählte Knoten durch einen Filter, wird die Auswahl gelöst und erscheint nach dem Zurücksetzen nicht unerwartet wieder.
- Der Projektfilter kennt jetzt auch Projekte aus vorhandenen Ereignisdaten und zeigt nur noch Knoten der gewählten Auswahl statt fremder, isolierter Knoten. Die echte Projektbindung folgt mit J12.
- „Nachrichten als Knoten“ und Entscheidungsknoten zeichnen jedes Ereignis nur einmal. Vorher blieb die direkte Kante zusätzlich bestehen; dadurch erschien dasselbe Ereignis im Detail und im Replay doppelt.
- Bildexport und Impulsanimation verwenden die tatsächliche Bildschirmskalierung. Bei 100 %, 150 % und 200 % stimmen exportiertes Bild, sichtbare Zeichenfläche und ausgewählter Knoten überein. Zuvor wurde das Bild fest auf doppelte CSS-Größe hochskaliert und die Impulsschicht blieb auf CSS-Auflösung.
- Lange Knotenbeschriftungen weichen am rechten Rand nach links aus und werden unten nicht abgeschnitten. Das verbessert kleine Fenster und den Export.

## Verlauf

| Datum      | Teilphase                               | Ergebnis                                                                                                                                                                                                   | Commit  |
| ---------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 01.01.2027 | L08a · Szenario und Bestandsprüfung     | Künstliche Daten mit mehreren Agenten, zwei Projekten und gleichnamigen Knoten; alle sieben Ansichten, Filter, Nachbarschaft, Mehrfachauswahl, Detailnavigation, Replay und Export geprüft                 | 43f95da |
| 01.01.2027 | L08b · Filter und Projektfilter         | Auswahl wird beim Filtern bereinigt; Projektfilter nutzt Projektwerte aus Fakten und beschränkt Knoten auf das Projekt                                                                                     | 43f95da |
| 01.01.2027 | L08c · Replay und gerichtete Ereignisse | Nachrichten- und Entscheidungsknoten ersetzen die direkte Kante; je Ereignis ein Kantenzug, Reihenfolge und Richtung je Eintrag erhalten; Regressionstests für vorwärts, rückwärts und denselben Zeitpunkt | 43f95da |
| 01.01.2027 | L08d · Bildexport und Skalierung        | Export und Impulse in nativer Geräteauflösung, Impulsfläche reagiert auf Fenstergröße, Beschriftungen weichen Rand aus                                                                                     | 43f95da |
| 01.01.2027 | L08e · Oberflächentest und Übergabe     | Neuer Test `tests/graph-l08-ui.mjs`, Prüfung auf Windows mit realem 150-%-Bildschirm und emuliert 200 % und 100 %; Übergabe                                                                                | 43f95da |

## Entscheidungen

| Anlass                                                                  | Wahl                                                                                                                                              | Begründung                                                                                                                 | Verworfen                                                                                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Auswahl blieb nach Filterwechsel versteckt erhalten                     | Sichtbare Knoten und Kanten mit der Szene abgleichen und Auswahl/Detail bereinigen                                                                | Detailansicht und Auswahlzustand widersprechen sich sonst; ein späteres Zurücksetzen öffnet ein altes Detail               | Auswahl nur beim Moduswechsel löschen                                                                 |
| Projektfilter zeigte alle Punkte und nur „Lokaler Arbeitsbereich“       | Punkteliste bei Projektfilter auf Projektknoten und Endpunkte gefilterter Beziehungen begrenzen; Auswahlmöglichkeiten aus `Fact.project` ergänzen | Nutzt vorhandene, reale Daten ohne Schema-, Chat- oder Hauptprozessänderung; J12 setzt die echte Projektbindung            | Projektknoten in `core/graph.ts` aus der Projekttabelle ableiten (J12, Namen und Pfade offen)         |
| Nachricht/Entscheidung als Knoten erschien zusätzlich als direkte Kante | Ersetzte Originalfakten nicht mehr an `network()` geben, aber für Ereignisliste und Export weiter als sichtbar führen                             | Ein Ereignis soll genau einen Kantenzug haben; Ereignisliste und Export bleiben vollständig und ohne Dopplung              | Extras nur bei `messages` erzeugen oder Originalfakt ganz entfernen (Bruch von Zeitleiste und Export) |
| Bildexport fest 2× CSS                                                  | Native Größe der Sigma-Knotenschicht verwenden; Impulsfläche mit `devicePixelRatio` und Fenstergröße führen                                       | Export ist auf jedem Bildschirm scharf und deckt sich mit der sichtbaren Auswahl; keine Resampling-Unschärfe bei 125/150 % | Fest 2× beibehalten (unscharf bei 100 %, 125 %, 150 %); 1× erzwingen (kleiner, auf Retina unscharf)   |
| Beschriftungen am Rand                                                  | Nach links ausweichen, wenn rechts kein Platz ist; unten begrenzen                                                                                | Kleine Fenster und Export schneiden lange Namen nicht mehr ab; Text bleibt lesbar                                          | Schriftgröße verkleinern oder Etiketten ganz ausblenden                                               |

## Fehlgeschlagene Wege

- Eine feste Exportgröße von 2× CSS wurde verworfen, weil Sigma bei 100 % und 150 % nur 1× beziehungsweise 1,5× rendert und der Export dann hochskaliert wird.
- Projektknoten in `core/graph.ts` aus der lokalen Projekttabelle zu erzeugen wurde zurückgestellt. Die Tabelle enthält lokale Pfade; Namen und Projektzuordnung gehören zu J12 und sollen nicht im Graph offengelegt werden.
- Canvas-Klicks in Oberflächentests brauchen mindestens den Doppelklick-Abstand von Sigma, sonst wird der zweite Klick als Doppelklick auf einen Knoten gewertet. Der Test wartet deshalb vor der Mehrfachauswahl.

## Fehler und Lösungen

| Symptom                                                                                                                 | Ursache                                                                                                  | Lösung                                                                            | Test                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Auswahl blieb nach Filterwechsel intern bestehen; Detailansicht verschwand und kam nach dem Aufheben des Filters zurück | Filterwechsel löste nur die Kantenauswahl, nicht die Knotenauswahl                                       | Effekt gleicht Auswahl und Kanten mit der sichtbaren Szene ab                     | `tests/graph-l08-ui.mjs` (Tagfilter um ausgewählten Knoten, Projektfilter)                                 |
| Projektfilter zeigte Knoten anderer Projekte als isolierte Punkte und nur „Lokaler Arbeitsbereich“ in der Auswahl       | Punkteliste hing nur vom Modus ab; Projektwerte aus Fakten wurden nicht angeboten                        | Projektfilter begrenzt Punkte; Auswahloptionen aus Projektpunkten und Fakten      | `tests/graph.test.ts` (gleichnamige Knoten zweier Projekte) und `graph-l08-ui.mjs`                         |
| Nachricht/Entscheidung mit Knoten erschien doppelt im Detail und Replay                                                 | Originalfakt blieb neben den zwei Teilkanten im Netzwerk                                                 | Originalfakt wird durch Teilkanten ersetzt; Ereignisliste führt ihn einmal        | `tests/graph.test.ts` (Knoten ohne doppelte Ereignisse), `graph-l08-ui.mjs` (Entscheidung und Chat-Replay) |
| Export bei 150 % hochskaliert (2102×1134 aus 1576×988), Impulsfläche nur 1051×659                                       | Export fest 2× CSS; Impulsfläche ohne `devicePixelRatio`; Impulsfläche wurde nur bei Animation angepasst | Export nutzt native Knotenschicht; Impulsfläche skaliert mit DPR und Fenstergröße | `tests/graph-l08-ui.mjs` (Exportmaße, Impulsmaße, Mittelpixel Export = Bildschirm = Auswahlfarbe)          |
| Impulsfläche nach Fensterverkleinerung noch in alter Größe                                                              | Kein Größenwechsel ohne laufende Animation                                                               | Fenster-Resize löst `animate()` aus und setzt die Fläche neu                      | `tests/graph-l08-ui.mjs` (kleines Fenster)                                                                 |
| Beschriftung am rechten Rand abgeschnitten                                                                              | Text begann immer rechts vom Knoten                                                                      | Text weicht nach links aus, wenn rechts zu wenig Platz ist                        | Sichtprüfung des kleinen Fensters; Export enthält dieselbe Beschriftung                                    |

## Gemeinsame Änderungen

Keine Änderung an Schema, IPC, Sicherheit, Abhängigkeiten, `package.json` oder zentralen Dokumenten. Betroffen sind nur Graphkomponenten und Graph-Tests:

- `shared/views.ts`: Projektfilter-Punkte, Ersetzen expandierter Ereignisse, Sichtbarkeitsrückführung für Ereignisliste/Export.
- `ui/network.tsx`: Bereinigung von Auswahl und Kantendetail, Projektauswahl aus Fakten.
- `ui/map.ts`: Beschriftung am Rand, Impulsfläche mit Geräteauflösung und Resize, Bildexport in nativer Größe.
- `tests/graph.test.ts`: drei neue Regressionstests (gleichnamige Knoten und Projekte, Ereignis ohne Dopplung, Replay vorwärts/rückwärts/Sprung mit Richtungen).
- `tests/graph-l08-ui.mjs`: neuer Oberflächentest; nicht in `package.json` eingetragen, Aufruf mit `node tests/graph-l08-ui.mjs`.

Offene Abstimmung: `shared/views.ts` und `ui/network.tsx` sind Graphlogik, keine gemeinsamen Dateien laut [Branch-Strategie](../entwicklung/BRANCH-STRATEGIE.md). J12 ändert voraussichtlich `core/graph.ts`, `core/tasks.ts` und `core/history.ts`; die hier ergänzten Tests modellieren Projektzuordnung auf Fakten und Verknüpfungen bereits mit `project`.

## Sicherheit

Text für SECURITY.md: keine neuen Kanäle, Rechte oder Speicherwege. Das Replay bleibt rein lesend und löst weder Versand noch Modell-, Datei- oder Terminalaktionen aus; der Test prüft, dass `graph()` vor und nach dem Replay gleich bleibt. Der Bildexport zeichnet nur die sichtbaren Graphschichten der aktuellen Ansicht in nativer Auflösung. Der Projektfilter zeigt nur Projekte aus bereits geladenen Graphereignissen und legt keine lokalen Pfade offen. Fremdtext bleibt auch im Export unverändert; die vorhandene Neutralisierung in `shared/replay.ts` ist nicht angefasst.

## Tests

Umgebung: Windows 11 x64 (Git Bash/MINGW64, Kernel 10.0.26300), Node v26.15.1, npm 11.21.3. **Keine macOS-Umgebung**: `uname -s` liefert `MINGW64_NT-10.0-26300`, `sw_vers` ist nicht vorhanden. Keine Linux-Läufe. Keine echten Modell- oder Netzanfragen; alle Daten künstlich im temporären Profil.

| Befehl                                            | Plattform                           | Ergebnis                                                                                                                                |
| ------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`                                   | Windows x64                         | bestanden                                                                                                                               |
| `npm test`                                        | Windows x64                         | 685 von 685 in 76 Dateien bestanden (vor der Formatierung; danach `graph.test.ts` 12/12 und `graph-texts.test.ts` 3/3 erneut bestanden) |
| `node tests/graph-ui.mjs`                         | Windows x64, real 150 %             | bestanden                                                                                                                               |
| `node tests/graph-l08-ui.mjs`                     | Windows x64, real 150 % (DPR 1,5)   | bestanden; Export 1576×988 aus natives 1576×988, Impulse 1576×988                                                                       |
| `NEXUS_GRAPH_SCALE=2 node tests/graph-l08-ui.mjs` | Windows x64, emuliert 200 % (DPR 2) | bestanden; Export und Impulse 2106×1334 = native Sigma-Größe                                                                            |
| `NEXUS_GRAPH_SCALE=1 node tests/graph-l08-ui.mjs` | Windows x64, emuliert 100 % (DPR 1) | bestanden; Export und Impulse 1044×639 = native Sigma-Größe                                                                             |

Der neue Oberflächentest prüft: alle sieben Ansichten, gleichnamige Knoten (Abteilung/Agent „Atlas“, zwei Notizen „Konzept“, zwei Aufgaben „Planung“), Filterkonsistenz, zwei Projekte auf Briefen, Mehrfachauswahl mit Umschalttaste, Detailnavigation über Ereigniszeilen, Nachbarschaft und Fokus, Replay mit Entscheidung und Nachrichtenknoten, Exportmaße, Pixelvergleich von Export, sichtbarem Bildschirm und Auswahlfarbe, kleines Fenster ohne waagerechten Überlauf und unveränderten Graphstand.

**Zeitgrenzen unter Last:** Mehrere vollständige `npm test`-Läufe während der Übergabe bestanden 685 von 685 (41,4 s und 48,9 s). Spätere Läufe auf demselben Stand meldeten 7, 1, 22 und 9 fehlgeschlagene Tests. Die belegten Fehlschläge sind Zeitüberschreitungen von 5 s in Git-nahen Dateien (`clone.test.ts`, `git.test.ts`, `worktrees.test.ts`, `vault-export.test.ts`), zum Beispiel „Test timed out in 5000ms“ in `vault-export.test.ts`; `vault-export.test.ts` allein bestand danach 3 von 3 in 4,6 s. Auf dem Rechner liefen währenddessen fremde Electron- und Node-Prozesse aus anderen NEXUS-Arbeitsordnern. `graph.test.ts`, `graph-texts.test.ts` und die Graph-Oberflächentests bestanden in jedem Lauf. Wie in [M08](M08.md) beschrieben, überschreiten Git-Pushtests unter Last ihre 5-s-Grenze. Vor einer Integration bitte einen vollständigen Lauf in ruhiger Umgebung wiederholen.

## Offen

- **macOS und echtes Retina fehlen.** Geprüft wurde Windows mit realem 150-%-Bildschirm und derselben Chromium-Engine mit erzwungener Skalierung 100 % und 200 %. Ein echter Mac mit 200 % ist offen.
- **Abweichung realer Bildschirm zu emulierter Skalierung:** Auf dem realen Windows-Bildschirm beträgt der Faktor 1,5 mit gebrochenen Pixelmaßen (1051 CSS → 1576 Gerätepixel). Die emulierten Läufe mit 1 und 2 sind glatt. Deshalb verwendet der Export die tatsächliche Knotenschichtgröße statt einer eigenen Rundung. Auf macOS ist `Segoe UI` nicht vorhanden; die Schrift fällt auf `sans-serif` zurück, die Textbreitenmessung für das Ausweichen der Beschriftung nutzt aber die tatsächlich verwendete Schrift.
- **Projektbindung:** Der Projektfilter kennt Werte aus `Fact.project`; `core/graph.ts` setzt für Auftragsnachrichten und Aufgabenereignisse weiterhin `local` und legt keine Projektknoten für registrierte Projekte an. Briefe tragen `project` bereits in der Datenbank. J12 muss Projektkennungen an Aufgaben, Läufe und Ereignisse binden und Projektknoten samt Namen ergänzen; der Projektfilter zeigt bis dahin bei künstlichen Projektwerten die rohe Kennung.
- **Projekt- und Werkzeugereignisse als neue Ereignisquelle (nur Vorschlag):** Für Werkzeugaufrufe und Projektwechsel fehlen reale Ereignisse im Graphen. Vorschlag: neue Aufgaben- oder eigene Ereignisse mit stabiler ID, Zeitpunkt, Akteur, Werkzeugname, Ergebnis und Dauer, ohne Rohausgabe oder Zugangsdaten; Farben und Typen in `shared/graph.ts` ergänzen; Aufnahme in `core/graph.ts` und Rechteprüfung mit M01 abstimmen. Keine Änderung in Chat, Datenbank oder `core/graph.ts` in diesem Branch.
- **Fehlende Ansichten:** Die sieben geforderten Ansichten (Global, Agenten, Organisation, Aufgaben, Wissen, Live, Lokal) sind vorhanden und umschaltbar. Es fehlen keine eigenen Ansichten, aber die obigen Datenquellen für Projekt- und Werkzeugereignisse; ein Chat-Replay als eigene Ansicht existiert nicht, der Chatverlauf ist ein Filter der Zeitleiste.
- **Chat-Replay:** Zeitleiste und Graph folgen gemeinsam der Zeitposition. Der Umschalter „Chatverlauf“ filtert derzeit nur die Ereignisliste; „Nachrichten als Knoten“ muss vor dem Start des Replays gesetzt sein. Wenn der Umschalter den Graphen synchron umschalten soll, muss der Zustand aus `ui/timeline.tsx` in `ui/network.tsx` gehoben werden. Als Vorschlag notiert, nicht umgesetzt.
- **Gerichtete Kanten:** Die Kante bleibt je Knotenpaar gebündelt; die Richtung steht in jedem Eintrag und in gerichteten Impulsen, es werden keine Pfeile gezeichnet. Das entspricht der Architekturentscheidung 6b. Pfeile wären eine Erweiterung der Zeichenlogik in `ui/map.ts`.
- **Lesbarkeit im kleinsten Fenster:** Das Fenster lässt sich unter Windows nur bis etwa 916×624 CSS verkleinern. Die Filterleiste bricht um, die Zeichenfläche bleibt etwa 726×480 ohne waagerechten Überlauf. Die Detailansicht überlagert rechts rund 310 CSS-Pixel der Zeichenfläche, die Legende bricht in zwei Zeilen um, und bei dichtem Layout können sich Beschriftungen überlagern. Der Test prüft Überlauf, Fläche und Exportmaße; die optische Beurteilung im Screenshot bleibt eine Beobachtung. Keine Layoutänderung an `ui/network.css` vorgenommen.
- **Navigation nach Filtern:** Das Kantendetail wird bei jedem Filterwechsel geschlossen; die Knotenauswahl bleibt nur, wenn der Knoten sichtbar bleibt. Ein Wechsel der Graphansicht setzt Auswahl und Filter wie bisher zurück.
- **Fensterereignis in `NetworkMap`:** `resize` aktualisiert die Impulsfläche. Ein Vollbildwechsel ohne Fenster-Resize setzt sie erst beim nächsten `update()` oder Impuls neu; bei leerer Fläche ist das unsichtbar.
- **Nächster Schritt:** Integration durch Claude 1, danach Mac-Lauf mit `npm ci`, `npm run build`, `npm test`, `node tests/graph-ui.mjs` und `node tests/graph-l08-ui.mjs` auf echter Hardware; danach J12 mit Projektknoten und Projektzuordnung.

## Übergaben

### Claude 1 · Integration

1. `freebuff/mac01-graph` nach `main` übernehmen. Basis ist `origin/main` 751d0c0; keine Konflikte im eigenen Branch erwartet.
2. `npm run build`, `npm test`, `node tests/graph-ui.mjs` und `node tests/graph-l08-ui.mjs` ausführen. Für die Skalierungsprüfung zusätzlich `NEXUS_GRAPH_SCALE=2 node tests/graph-l08-ui.mjs` und `NEXUS_GRAPH_SCALE=1 node tests/graph-l08-ui.mjs` (oder `NEXUS_GRAPH_SCALE=2` auf macOS).
3. `tests/graph-l08-ui.mjs` nutzt `board-host.cjs` offline und ein temporäres Profil; keine Modellaufrufe, keine Netzabrufe. Das Skript ist bewusst nicht in `package.json` eingetragen, um die gemeinsame Datei nicht zu ändern.
4. Statusvorschlag für FREEBUFF.md: „teilweise · P1. Graphfilter, Nachrichten-/Entscheidungsknoten, Projektfilter und Bildexport unter Windows geprüft, [Übergabe](../uebergaben/MAC01.md). macOS und echte Retina-Prüfung offen; Projekt- und Werkzeugereignisse als Vorschlag dokumentiert.“
5. Text für CHANGELOG aus [Änderungen für den Nutzer](#änderungen-für-den-nutzer) übernehmen; Sicherheitstext aus [Sicherheit](#sicherheit).

### J12 · Echte Projekttrennung

- `tests/graph.test.ts` und `tests/graph-l08-ui.mjs` erwarten, dass Fakten und aktuelle Verknüpfungen (`links`) das Feld `project` tragen können. Der Projektfilter in `shared/views.ts` behält Projektknoten `Projekt:<wert>` und zeigt sonst nur Endpunkte gefilterter Beziehungen.
- `ui/network.tsx` bietet Projektwerte aus `data.facts` an; sobald `core/graph.ts` Projektknoten mit Namen liefert, werden diese Namen verwendet. Briefe (`letters.project`) sind bereits vorhanden; Aufgaben, Läufe und Aufgabenereignisse stehen noch auf `local`.
- Bitte Projektknoten mit Titel statt lokalem Pfad liefern und die Projektzuordnung auch an Aufgaben-, Auftrags- und Notizdaten durchreichen; dann die Tests um echte Projektbindung erweitern.

### L09 · Gedächtnis und OB07

- Der Graph filtert Wissen weiterhin nur über `visible=1 AND archived=0`; entzogene Rechte und Projektbindung für Wissen sind nicht Teil dieses Branches.
- Gleiche Titel erzeugen getrennte Knoten über die Wissens-ID; OB07 kann Verknüpfungen von Entscheidungen zu Aufgaben über bestehende Fakten-IDs aufbauen. Der Entscheidungsknoten wird aus `f.relation === 'Entscheidung'` mit Name aus dem mittleren Textteil gebildet; eine stabilere Bezeichnung wäre dort anschlussfähig.

### M08 · Leistung

- Die Sichtbarkeitsrückführung in `shared/views.ts` läuft linear über die erzeugten Extras und Kanten; bei 50.000 Einträgen bleibt sie im Rahmen der bestehenden Schleifen. `ui/network.tsx` baut die Projektoptionen nur beim offenen Filter aus `data.facts`, nicht bei jedem Ansichtswechsel.
- Der Bildexport zeichnet weiterhin alle Canvas-Schichten der Zeichenfläche; die native Größe entspricht der bisherigen Sigma-Zeichenfläche und ist bei 100 % kleiner als der frühere 2×-Export.
