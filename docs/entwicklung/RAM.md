# Arbeitsspeicher in NEXUS

Die größten gemessenen Speicherspitzen entstanden beim gleichzeitigen Laden vieler Aufgabenergebnisse. Die überarbeitete Fassung lädt für das Board nur Kartendaten und liest die vollständige Aufgabe beim Öffnen nach. Die Grafikausgabe, die Electron-Prozesse und der Speicher lokaler Modelle sind in diesen Messungen nicht enthalten.

## Vergleich mit dem ZIP-Stand 16f7a11

Median aus drei frischen Node-Prozessen pro Fall auf macOS mit Apple Silicon. Die Spalten „Spitze“ zeigen den höchsten residenten Speicher des Prozesses einschließlich Datenbankstart. Die Zeit bezieht sich jeweils auf die einzelne Operation. Die Werte sind keine Prognose für einen anderen Datenbestand.

| Vorgang | Spitze vorher | Spitze jetzt | Zeit vorher | Zeit jetzt |
| --- | ---: | ---: | ---: | ---: |
| Datenbank öffnen | 193,64 MiB | 71,28 MiB | 39,1 ms | 12,3 ms |
| Aufgabenliste fürs Board lesen | 257,67 MiB | 71,44 MiB | 25,3 ms | 11,1 ms |
| Graph lesen und Ansicht berechnen | 258,31 MiB | 109,88 MiB | 35,6 ms | 36,3 ms |
| Zu großen Wissensexport zurückweisen | 240,55 MiB | 76,77 MiB | 80,4 ms | 16,0 ms |

Der Graph brauchte im Median 0,7 ms länger. Beim Board sank der zusätzliche JavaScript-Heap direkt nach dem Lesen von 62,91 auf 0,77 MiB. Dieser Wert ist eine Momentaufnahme. Die Prozessspitzen darf man nicht addieren, weil jede Messung den Start einschließt.

Der Test erzeugt eine temporäre SQLite-Datenbank mit 1.000 Karten zu je 32.000 Ergebniszeichen, 1.000 Chatnachrichten zu je 8.000 Zeichen und 250 Notizen mit je 60.000 Umlauten. Das Exportbeispiel prüft das Abweisen einer Datei über dem Limit. Für kleinere und erfolgreiche Exporte gelten andere Werte. Die Daten liegen getrennt vom Benutzerprofil und werden nach dem Test gelöscht.

## Speicherlecks prüfen

In einem weiteren Prozess liefen Board und Graph 25-mal nacheinander. Nach jeweils fünf Durchläufen wurde die Speicherbereinigung von V8 ausgelöst. Die Werte stammen aus einem einzelnen Durchlauf.

| Durchläufe | Heap vorher | Heap jetzt | RSS vorher | RSS jetzt |
| ---: | ---: | ---: | ---: | ---: |
| 5 | 9,89 MiB | 9,86 MiB | 502,92 MiB | 246,88 MiB |
| 10 | 9,91 MiB | 9,87 MiB | 712,94 MiB | 248,53 MiB |
| 15 | 8,60 MiB | 19,40 MiB | 713,13 MiB | 249,28 MiB |
| 20 | 8,53 MiB | 9,86 MiB | 713,09 MiB | 253,45 MiB |
| 25 | 8,53 MiB | 9,87 MiB | 713,17 MiB | 254,33 MiB |

Der belegte JavaScript-Heap wuchs in keiner Fassung durchgehend an. Der Ausschlag bei Durchlauf 15 ging zurück. Der residente Prozessspeicher (RSS) enthält auch native Reserven, SQLite und von V8 bereits angeforderten Speicher. Ein steigender RSS allein belegt kein Leck. Messwerte aus dem laufenden Electron-Fenster stehen im [Bericht zu M08a](../reviews/M08-STABILITAET.md). Ein mehrstündiger Lauf steht aus.

## Änderungen und verbleibende Grenzen

| Bereich | Ursache und Änderung |
| --- | --- |
| Aufgaben | Beim Start lagen sämtliche serialisierten Karten und die daraus erzeugten Objekte gleichzeitig vor. SQLite sucht jetzt nur die IDs aktiver Checkpoints. Die Liste fürs Board enthält die Suchfelder und die Version. Ergebnisse und Ereignisse werden einzeln abgerufen und beim Schließen freigegeben. Die alten vollständigen Abrufe bleiben verfügbar. |
| Chat | Raum und Zitat werden direkt nach ID gelesen. Die Abfrage bindet ein Zitat an den aktuellen Raum. Beim Öffnen eines Raums wird weiterhin der gesamte Verlauf angezeigt. Sehr lange Chats bleiben ein Kandidat für seitenweises Nachladen mit vollständiger Thread-Suche. |
| Graph | Iteratoren ersetzen vollständige Zwischenlisten für Aufträge, Nachrichten, Zustellungen und Aufgabentexte. Vorab gelesene IDs erhalten Querverweise. Die Oberfläche berechnet den globalen Suchindex bei Bedarf und pausiert Aktualisierungen hinter dem Terminal. Die Darstellung ist auf 500 Knoten und 3.000 Kanten begrenzt. Suche und Replay halten weiterhin die vollständigen Ereignisse vor. |
| CLI und HTTP | Codex- und Claude-Ausgaben werden zeilenweise für Vorschau, Verbrauch und Ergebnis ausgewertet. Das Ausgabelimit bleibt auch ohne Protokollkopie aktiv. Fehlerhafte lokale HTTP-Antworten werden abgebrochen, der Lesestream wird bei Abschluss oder Fehler freigegeben. |
| Wissen | Der Export zählt die UTF-8-Bytes mit Einrückung und Trennzeichen pro Eintrag und stoppt über 5 MiB. Ein gültiger Export bleibt ein vollständiger JSON-String für die bestehende Schnittstelle. Beim Schließen des Editors werden Katalog und Formular geleert. |

## Architektur und Bibliotheken

- **Electron und React** bilden die Oberfläche. Vor einem Wechsel zu einer WebView-Lösung wie Tauri sollten Hauptprozess, Renderer und GPU getrennt gemessen werden. Ein Wechsel würde auch die Node-Integration für SQLite, Kindprozesse und Terminals betreffen. Für den gemessenen Engpass genügte die gezieltere Datenabfrage.
- **Sigma, Graphology und ForceAtlas2** laden bereits erst beim Öffnen des Graphen. Beim Profiling sind vor allem die Anzahl gespeicherter Ereignisse, die Graphobjekte und WebGL-Flächen interessant. Falls die Datenmenge weiter wächst, zuerst Ereignisdetails nach ID nachladen und Replay separat messen. Eine vereinfachte Canvas-Ansicht wäre nur bei reduzierten Anforderungen an Interaktion und Layout sinnvoll.
- **xterm und node-pty** laden bei Bedarf. Bis zu sechs Terminals behalten jeweils 5.000 Zeilen und einen eigenen Shell-Prozess. Eine einstellbare Verlaufslänge wäre eine Möglichkeit für Geräte mit wenig RAM. Der bestehende Verlauf wurde beibehalten.
- **Ollama und LM Studio** laufen separat. Modellgewichte und Kontextspeicher im jeweiligen Dienst messen. Die vorliegenden Zahlen enthalten keine Modellaufrufe und erlauben keine Aussage über deren Speicherbedarf.

## Messung wiederholen

Mit den Projektabhängigkeiten und Node.js 26 im Projektordner ausführen.

```sh
npm ci
npm test
npm run test:load
npm run test:ram
npm run test:desktop
```

Der Befehl für den RAM-Test baut das Projekt, prüft zwölf Fälle und startet die Messung. Zum Vergleich dieselbe Datei `tests/ram.mjs` auch in den gebauten Originalstand kopieren und dort `node tests/ram.mjs` ausführen. Die Messung erkennt die ursprüngliche Aufgabenliste. Die Kennzahlen stammen aus `process.memoryUsage()` und `process.resourceUsage().maxRSS`. Für belastbare Vergleiche Node-Version, Rechner und Datensatz gleich halten.

Für eine Objektanalyse nach dem Build eignet sich ein lokaler Testprozess mit künstlichen Daten.

```sh
node --inspect-brk tests/load.mjs
```

In Chrome über `chrome://inspect` den Prozess öffnen, im Bereich Memory die Aufzeichnung der Speicherzuweisungen starten und die Ausführung fortsetzen. Für die Oberfläche in einem lokalen Entwicklungsfenster vor und nach wiederholtem Öffnen und Schließen von Board, Bibliothek, Graph und Terminal jeweils einen Heap-Snapshot aufnehmen. In der Vergleichsansicht auf zurückgehaltene Größe, abgetrennte DOM-Knoten, Listener und Referenzketten achten. Native Speicherwerte zusätzlich in der macOS-Aktivitätsanzeige oder im Windows-Task-Manager beobachten. Heap-Snapshots können vollständige Inhalte enthalten und sollten nur mit synthetischen Testprofilen erstellt werden.

## Historischer Prüfstand der ZIP-Vorlage

Die Windows-Ergebnisse nach der Integration stehen im [Umsetzungsprotokoll](UMSETZUNG.md).

GitHub und die npm-Registry waren aus der Arbeitsumgebung nicht erreichbar. Für beide Fassungen wurden in einem getrennten Verzeichnis Node.js 24.20.0, TypeScript 5.9.3, Node-Typen 25.9.5 und Zod 4.5.4 aus lokalem Bestand verwendet. Die Sperrdatei des Projekts blieb unverändert. Der strikte Kernbuild ohne Electron-Einstieg, Preload und node-pty sowie der bestehende Lasttest und alle zwölf neuen Node-Tests bestanden. Die drei geänderten React-Ansichten wurden isoliert mit React-Typen, einer Deklaration für das fehlende Icon-Modul und der erzeugten Schnittstelle der Graphkarte geprüft.

Ein zusätzlicher lokaler Vergleich ergab gleiche Ergebnisse bei 20.000 Kombinationen von CLI-Zeilen und bei 42 Graphansichten auf einem gemischten Datenbestand. Die vollständige Build-Kette mit den festgeschriebenen Abhängigkeiten, Vitest, die Electron-Oberfläche und die Plattformpakete sind noch ungeprüft. Es wurden keine Nutzerverläufe, Live-Anbieter oder kostenpflichtigen Dienste verwendet.
