# M08 · Stabilität und Belastung

Stand 72ec82b (M04b), gemessen am 29.12.2026 unter Windows 11 mit Node 26.15.1, Electron 45.8.2 und 32 GB RAM. Alle Daten sind künstlich und liegen in temporären Profilen. Keine Modellaufrufe, keine kostenpflichtigen Dienste.

## Ergebnis

NEXUS verlor in den geprüften Fällen keine bestätigten Datensätze und hinterließ keine Prozesse. Ein Speicherleck wurde nicht gefunden. Das größte Problem sind sehr lange Chats. Bei 10.000 Nachrichten in einem Chat blockiert jedes getippte Zeichen das Fenster für etwa 160 ms.

M08 ist damit nur teilweise abgeschlossen. Die offenen Punkte stehen am Ende.

**Nachtrag vom 29.12.2026.** D1 und D2 sind behoben. Die Werte vor und nach der Änderung stehen unter [Lange Chats nach der Optimierung](#lange-chats-nach-der-optimierung). Die übrigen Tabellen zeigen den Stand 72ec82b.

**Nachtrag vom 30.12.2026.** D3 und D5 sind behoben, siehe [Leitstand und Graph nach der Optimierung](#leitstand-und-graph-nach-der-optimierung) und [Verlorene Antworten des Teamservers](#verlorene-antworten-des-teamservers). Der Satz zum Speicherleck oben galt für die damals geprüften Wege. Terminals waren nicht dabei, und dort gab es eines. Es ist behoben, siehe [Dauerlauf](#dauerlauf-über-drei-stunden).

**Abnahme.** Unter Windows sind alle Messungen abgeschlossen. **Die Abnahme auf macOS fehlt.** Kein Wert in diesem Bericht wurde auf macOS gemessen.

**Abschlussmessung vom 30.12.2026.** Der gemeinsame Stand mit der Warteschlange aus M07 ist so schnell wie M08 davor. Vier gleichzeitige Aufträge laufen ohne Verlust und ohne Doppelung. Die Seitenleiste ist beschleunigt. Der Gesamtspeicher des Fensters wächst unter Dauerlast langsam, ohne dass NEXUS Daten festhält, siehe [Abschlussmessung nach M07](#abschlussmessung-nach-m07).

## Datenmengen

| Daten | Stufe 1 | Stufe 2 | Stufe 4 |
|---|---:|---:|---:|
| Projekte | 50 | 100 | 200 |
| Agenten | 100 | 200 | 400 |
| Aufgaben | 1.000 | 2.000 | 4.000 |
| Chatnachrichten | 5.000 | 10.000 | 20.000 |
| davon in einem Chat | 2.500 | 5.000 | 10.000 |
| Aufträge | 500 | 1.000 | 2.000 |
| Notizen | 250 | 500 | 1.000 |
| Datenbank | 11,6 MiB | 23,0 MiB | 45,8 MiB |

## Ladezeiten im Fenster

Zeit vom Klick bis zur fertig berechneten Ansicht im echten Electron-Fenster. Median aus fünf Wechseln, beim langen Chat aus drei. Werte in Millisekunden.

| Ansicht | Stufe 1 | Stufe 2 | Stufe 4 |
|---|---:|---:|---:|
| Leitstand | 55 | 97 | 209 |
| Aufgaben | 24 | 48 | 96 |
| Chats | 23 | 40 | 80 |
| Ergebnisse, einschließlich kurzer Eingabepause | 261 | 310 | 406 |
| Wissen | 22 | 44 | 98 |
| Graph, bis zur Zeichenfläche | 93 | 62 | 101 |
| **Langen Chat öffnen** | 486 | 1.130 | **3.283** |
| **Ein Zeichen im langen Chat tippen** | 35 | 76 | **163** |
| **Senden bis zur Anzeige** | 227 | 453 | **1.142** |

Mit geöffnetem langem Chat belegte der Renderer 378, 545 und 1.184 MiB. Der Programmstart dauerte zwischen 0,6 und 0,8 Sekunden, der erste Start nach dem Build 2,1 Sekunden.

## Lesezeiten im Hauptprozess

| Vorgang | Stufe 1 | Stufe 2 | Stufe 4 |
|---|---:|---:|---:|
| Profil öffnen | 6,2 ms | 9,9 ms | 16,9 ms |
| Aufgabenkarten | 5,5 ms | 11,0 ms | 20,2 ms |
| Langen Chat lesen | 10,8 ms | 22,3 ms | 46,1 ms |
| Leitstand | 20,2 ms | 44,1 ms | 110,8 ms |
| Graph lesen | 38,7 ms | 70,2 ms | 138,2 ms |
| Ergebnisse ohne Treffer durchsuchen | 33,9 ms | 67,0 ms | 127,8 ms |
| Chatnachricht speichern | 1,6 ms | 1,6 ms | 1,7 ms |
| Aufgabe speichern | 1,4 ms | 1,4 ms | 1,6 ms |
| Profil sichern und prüfen | 91 ms | 179 ms | 454 ms |

Die Lesezeiten wachsen ungefähr mit der Datenmenge. Das Speichern bleibt gleich schnell. Ein Projektordner mit 2.000 Dateien wird in 31 ms gelesen, größere Ordner weist NEXUS wie vorgesehen ab. Der Git-Status mit 5.001 neuen Dateien dauerte 67 ms.

## Speicher bei wiederholten Aktionen

30 Durchläufe durch alle sechs Ansichten auf Stufe 1, jeweils mit Öffnen des langen Chats. Gemessen nach Speicherbereinigung.

| Durchlauf | Heap Renderer | DOM-Knoten | Listener | Heap Hauptprozess | Renderer gesamt |
|---:|---:|---:|---:|---:|---:|
| 5 | 9,3 MiB | 7.907 | 751 | 24,3 MiB | 197 MiB |
| 10 | 9,4 MiB | 7.907 | 751 | 24,1 MiB | 205 MiB |
| 20 | 9,4 MiB | 7.907 | 751 | 14,2 MiB | 215 MiB |
| 30 | 9,5 MiB | 7.907 | 751 | 14,2 MiB | 202 MiB |

Im Datenkern blieb der Heap über 60 Durchläufe auf Stufe 4 bei 9,6 bis 9,7 MiB.

**Vergleich mit dem Ausgangsstand.** `tests/ram.mjs` ergab früher unter Windows 10,68 MiB nach fünf und 10,60 MiB nach 25 Zyklen. Auf b94a94f waren es 10,81 und 10,73 MiB. Die Werte in [RAM.md](../entwicklung/RAM.md) stammen von macOS und sind nicht direkt vergleichbar. Für das Fenster gab es bisher keinen Ausgangswert. Die Tabellen oben sind der erste.

## Abbrüche und Neustarts

| Prüfung | Ergebnis |
|---|---|
| 600 Chataufträge an einen nachgestellten lokalen Dienst, davon 500 mit Verbindungsabbruch, defekter Antwort, Serverfehler oder Stopp | Jeder Auftrag endet mit dem richtigen Zustand. Der folgende Auftrag läuft normal. Am Ende blieb nur eine ruhende Verbindung. |
| 3.000 Aufträge in einem längeren Einzellauf auf b94a94f | Heap zwischen 16,7 und 18,3 MiB, kein dauerhafter Anstieg |
| 15 Neustarts des Teamservers, 30 Antworten gehen nach dem Speichern verloren | 90 Einträge vorhanden, keine Dubletten |
| 20 abgebrochene Befehle mit eigenem Kindprozess | Beide Prozesse nach höchstens 139 ms beendet |
| 25 harte Abstürze während laufender Schreibvorgänge | 1.372 bestätigte Datensätze vorhanden, Datenbankprüfung ohne Fehler, keine Einträge mehr im Zustand „läuft“ |
| Unterbrochene Aufgabe fortsetzen | Abgeschlossen, ein Teilergebnis, zwei gezählte Aufrufe |
| 100 Neustarts des Profils | Datenbestand gleich, Öffnen unverändert bei rund 6 ms |
| 3 harte Abstürze der ganzen App während eines Chatauftrags | Alle Prozesse beendet, Neustart in 0,4 Sekunden, Auftrag als unterbrochen sichtbar |

## Lange Chats nach der Optimierung

Beide Stände liefen mit demselben Messskript auf Kopien derselben drei Profile. Vorher ist 7889220, nachher D1b. Das Fenster war außerhalb des Bildschirms sichtbar, damit es mit normaler Bildrate zeichnet.

| Messwert | 2.500 vorher | nachher | 5.000 vorher | nachher | 10.000 vorher | nachher |
|---|---:|---:|---:|---:|---:|---:|
| Chat öffnen | 428 ms | 22 ms | 1.075 ms | 27 ms | 2.626 ms | 33 ms |
| Ein Zeichen tippen | 40 ms | unter 1 ms | 107 ms | unter 1 ms | 159 ms | unter 1 ms |
| Senden bis zu allen vier Antworten | 282 ms | 51 ms | 441 ms | 55 ms | 1.146 ms | 70 ms |
| Heap des Renderers | 39,4 MiB | 8,1 MiB | 72,3 MiB | 9,6 MiB | 136,5 MiB | 12,6 MiB |
| Renderer gesamt | 462 MiB | 170 MiB | 608 MiB | 186 MiB | 1.036 MiB | 220 MiB |
| DOM-Knoten im ganzen Fenster | 96.984 | 12.498 | 192.634 | 19.398 | 383.934 | 33.198 |

Im Datenkern dauert das Lesen des sichtbaren Ausschnitts auf allen Stufen 0,6 ms statt 11 bis 49 ms. Übertragen werden 0,1 statt bis zu 8,4 MiB.

| Untersucht | Ergebnis |
|---|---|
| Neuladen ganzer Verläufe | Jede Aktualisierung liest nur noch höchstens 121 Nachrichten um die sichtbare Stelle. |
| Nachrichtenliste | Beim Scrollen lädt NEXUS in beide Richtungen nach und gibt entfernte Nachrichten frei. Die Position bleibt auf 2 Pixel genau. |
| Zeichnen | Tippen zeichnet keine Nachricht mehr neu. Der Verlauf in der Seitenleiste wird nur bei Änderungen an Aufträgen neu gezeichnet. Dadurch öffnen auch Aufgaben, Wissen und Chats auf Stufe 4 in 5 bis 19 statt 82 bis 94 ms. |
| Datenbank | Die Indizes für Raum und Bezug sind vorhanden und werden genutzt. Kein neuer Index, keine Migration. Einzelabfragen der Empfänger je Nachricht sind zusammengefasst. |
| Speicher | Der Bedarf des Chats hängt nicht mehr von seiner Länge ab. Der Rest wächst durch die 2.000 Aufträge in der Seitenleiste. |

`tests/letters-ui.mjs` prüft an 600 Nachrichten, dass beim Scrollen keine fehlt und dass Suche mit Sprung zur Fundstelle, Threads, Zitate, Reaktionen, Gelesen-Vermerk und die Auswahl alter Nachrichten für Freebuff erhalten bleiben.

**Geändertes Verhalten.** Wer ältere Nachrichten liest, wird bei einer neuen Antwort nicht mehr ans Ende gezogen. Lange Chats haben dafür die Schaltflächen „Zum Anfang“ und „Zu den neuesten Nachrichten“. Die Freebuff-Übergabe zeigt zuerst die letzten 100 Nachrichten, ältere folgen auf Klick.

## Leitstand und Graph nach der Optimierung

Vorher ist 1b2f06a, nachher M08b (4c2a582). Beide Stände lasen Kopien desselben Profils, abwechselnd gemessen. Das Profil ist dichter als in M08a: über 40.000 Nachrichten, 5.000 Aufgaben mit Abhängigkeiten, 4.000 verknüpfte Notizen. Der Graph hat damit 50.800 Einträge und 28.476 Verbindungen.

| Hauptprozess, Median | Vorher | Nachher |
|---|---:|---:|
| Graph lesen | 252 bis 300 ms | 170 bis 203 ms |
| Graph für die Übertragung aufbereiten | 52 bis 61 ms | rund 30 ms |
| Übertragene Menge | 48,5 MiB | 17,7 MiB |
| Leitstand lesen | 186 bis 224 ms | 100 bis 111 ms |

Im Fenster wurden bei offener Ansicht 50 Aufgaben im Abstand von 200 ms gespeichert. Angegeben sind beide Läufe.

| Wert | Leitstand vorher | nachher | Graph vorher | nachher |
|---|---:|---:|---:|---:|
| Ansicht öffnen | 245 / 378 ms | 282 / 154 ms | 842 / 994 ms | 549 / 375 ms |
| Hauptprozess blockiert, Summe | 13,3 / 15,8 s | 2,4 / 2,3 s | 14,7 / 17,4 s | 1,6 / 1,3 s |
| Prozessorzeit des Hauptprozesses | 13,6 / 15,7 s | 3,2 / 2,8 s | 16,9 / 19,6 s | 2,8 / 2,6 s |
| Speichern, Median | 65 / 126 ms | 3 / 3 ms | 5 / 4 ms | 3 / 3 ms |
| Speichern, längster Wert | 158 / 235 ms | 137 / 104 ms | 849 / 1.396 ms | 529 / 451 ms |
| Fenster blockiert, Summe | 0 | 0 | 6,8 / 7,9 s | 1,0 / 1,1 s |
| Heap des Fensters | 14 MiB | 13 bis 14 MiB | 131 MiB | 70 / 46 MiB |

Ein Vergleich aller 50.800 Einträge einschließlich der nachgeladenen Texte ergab keinen Unterschied zum alten Stand. Bei großen Beständen erscheinen fremde Änderungen etwas später, weil die Pause zwischen zwei Aktualisierungen mit der Lesedauer wächst. Ein einzelner Lesevorgang blockiert den Hauptprozess bei dieser Datenmenge weiterhin für bis zu 0,4 Sekunden.

## Verlorene Antworten des Teamservers

In `tests/stress/recovery.mjs` gehen über 15 Neustarts 30 Antworten nach dem Speichern verloren. Vorher endete jede Wiederholung mit „Versionskonflikt“. Jetzt erkennt NEXUS alle 30 als eigene Änderung, weiterhin ohne Dubletten. Eine Änderung mit anderem Inhalt, von einem anderen Mitglied oder mit neuerer Version bleibt ein Konflikt.

## Große Ordner und Notizbestände

Projekt mit rund 22.000 versionierten Dateien, 1.000 geänderten und 3.000 neuen. 4.000 Notizen. Gemessen im Fenster, während zwei Dauerläufe liefen.

| Vorgang | Median | Hauptprozess längstens blockiert |
|---|---:|---:|
| Ordner mit 2.000 Dateien lesen | 58 ms | 60 ms |
| Ordner in 40 Ebenen Tiefe | 8 ms | 18 ms |
| Git-Status mit 3.900 Änderungen | 700 ms | 20 ms |
| Notizen durchsuchen | 55 ms | 23 ms |
| **Ansicht „Wissen“ öffnen** | **3.192 ms** | 23 ms |

Die Ansicht „Wissen“ zeichnete alle Einträge auf einmal. Jetzt sind es 200 je Schritt. Das Öffnen dauert damit 309 bis 323 ms, mit 1.284 statt 20.283 DOM-Elementen.

## Dauerlauf über drei Stunden

Zwei Läufe zu je 180 Minuten liefen gleichzeitig im echten Fenster, einer mit und einer ohne Terminalkorrektur. Jeder Zyklus wechselt vier Ansichten, startet drei Aufträge (Erfolg, Abbruch, Stopp), öffnet und schließt ein Terminal, führt Git-Befehle mit einem Commit aus und schreibt dreimal in einen Teamserver, der jede dritte Antwort verliert. Jeder zehnte Zyklus klont ein Projekt. Nach jeder Stichprobe wurde der Speicher bereinigt.

Der Lauf mit Korrektur umfasste 691 Zyklen mit 2.073 Aufträgen, 691 Terminals, 691 Commits, 70 Klonen und 2.072 verlorenen Serverantworten. Beide Läufe endeten ohne Fehler.

| Median | 2. Viertel ohne | letztes ohne | 2. Viertel mit | letztes mit |
|---|---:|---:|---:|---:|
| **Offene Ressourcen im Hauptprozess** | 267 | **616** | 3 | **3** |
| **Handles des Hauptprozesses** | 1.246 | **1.616** | 975 | **975** |
| Heap des Hauptprozesses | 12,8 MiB | 13,6 MiB | 12,6 MiB | 13,2 MiB |
| Hauptprozess gesamt | 194 MiB | 201 MiB | 196 MiB | 198 MiB |
| Kindprozesse | 3 | 3 | 3 | 3 |
| Prozessorzeit des Hauptprozesses | 4,1 % | 3,6 % | 3,9 % | 3,6 % |
| Heap des Fensters | 14,7 MiB | 20,4 MiB | 14,6 MiB | 20,4 MiB |
| Fenster gesamt | 214 MiB | 302 MiB | 208 MiB | 291 MiB |
| DOM-Knoten | 15.712 | 27.578 | 15.712 | 27.544 |
| Profilstand lesen (`snapshot`) | 47 ms | 75 ms | 45 ms | 73 ms |

**Das Fenster wächst mit den Daten, nicht durch ein Leck.** Je Auftrag kommen etwa 11 DOM-Knoten, ein Listener und 6 KiB Heap hinzu, weil die Seitenleiste jeden Auftrag zeichnet. Zwei Gegenproben:

- Nach 600 weiteren Aufträgen und dem Neuladen des Fensters waren alle 13.336 Knoten wieder da. Der Heap lag zuerst bei 9,3 statt 12,0 MiB und nach drei weiteren Aufträgen bei 11,8 MiB. React hält nach der ersten Änderung eine zweite Fassung jeder Zeile.
- 300 Runden durch vier Ansichten ohne neue Aufträge ließen Knoten und Listener unverändert. Der Heap stieg von 7,6 auf 8,6 MiB und flachte dabei ab (0,6, 0,3 und 0,1 MiB je 100 Runden).

Der Dauerlauf lädt das Fenster seitdem am Ende neu und zeigt beide Werte.

## Scrollen während des Nachladens

Beim Wiederholen der Tests fiel ein Fehler aus D1b auf. Trafen nachgeladene Nachrichten ein, bevor der Browser das letzte Scrollen gemeldet hatte, stellte NEXUS die alte Position wieder her. Der Scrollschritt ging verloren. Jetzt wird die Position unmittelbar vor dem Einsetzen gelesen.

| `tests/letters-ui.mjs` | Ohne Korrektur | Mit Korrektur |
|---|---:|---:|
| Fehlgeschlagene Läufe | 6 von 6 | 0 von 12 |

Der Test lief bisher in einem versteckten Fenster, das nur einmal je Sekunde zeichnet. Er fand den Fehler dadurch nur zufällig. Jetzt zeichnet das Fenster mit üblicher Bildrate, und der Test scrollt schneller, als der Browser meldet. Er dauert 46 statt rund 100 Sekunden.

## Abschlussmessung nach M07

Verglichen sind drei Stände auf Kopien derselben Profile: M08 vor der Integration (12953bc), der gemeinsame Stand (eeebc27, enthält `main` b00cfc5) und derselbe Stand mit gekürzter Seitenleiste. Die ersten beiden liefen abwechselnd in drei Runden, zuletzt in umgekehrter Reihenfolge. Angegeben ist der Median. Der dritte Stand lief einmal. Auf dem Rechner liefen zeitweise Tests anderer Agenten.

### Ansichten auf Stufe 4

| Wert | M08 | Gemeinsamer Stand | Mit neuer Seitenleiste |
|---|---:|---:|---:|
| Leitstand | 80 ms | 79 ms | 82 ms |
| Aufgaben | 18 ms | 18 ms | 8 ms |
| Ergebnisse, einschließlich Eingabepause | 338 ms | 336 ms | 329 ms |
| Wissen | 14 ms | 15 ms | 5 ms |
| Graph, bis zur Zeichenfläche | 22 ms | 18 ms | 22 ms |
| Langen Chat öffnen | 33 ms | 32 ms | 20 ms |
| Senden bis zu allen vier Antworten | 76 ms | 101 ms | 78 ms |
| **DOM-Knoten nach dem Chat** | 30.368 | 30.381 | **9.483** |
| Heap des Fensters | 12,7 MiB | 12,9 MiB | 8,0 MiB |
| Fenster gesamt | 223 MiB | 223 MiB | 166 MiB |
| **Start mit aktuellem Profil** | 1,1 s | nicht einzeln gemessen | **0,6 s** |

„Senden“ schwankte je Stand zwischen 67 und 110 ms, der Unterschied ist nicht belastbar. Auch Leitstand und Graph bei laufenden Änderungen sowie alle Lesezeiten im Hauptprozess liegen in der Streuung.

Der erste Start eines älteren Profils dauert einmalig länger, auf Stufe 4 rund 0,4 Sekunden. NEXUS sichert das Profil vor dem Wechsel des Schemas. Das ist beabsichtigt.

### Warteschlange

`tests/stress/queue.mjs` stellt je Durchgang 48 Aufträge ein: 24 Chatnachrichten in 20 Räumen, 16 Aufgaben und 8 Direktaufträge. Ein nachgestellter Aufruf dauert rund 300 ms. Der Leitstand ist dabei geöffnet. Angegeben sind beide Läufe.

| Gleichzeitige Aufträge | 1 | 2 | 4 |
|---|---:|---:|---:|
| Dauer für 48 Aufträge | 17,2 / 17,3 s | 9,3 / 10,3 s | 5,7 / 6,6 s |
| Höchstens gleichzeitig gelaufen | 1 | 2 | 4 |
| Einen Schritt einreihen, Median | 20 / 21 ms | 28 / 35 ms | 37 / 51 ms |
| Profilstand lesen, Median | 3,2 / 3,3 ms | 3,5 / 5,3 ms | 3,5 / 4,9 ms |
| Hauptprozess längstens blockiert | 54 / 45 ms | 64 / 109 ms | 124 / 128 ms |
| Fenster blockiert | 0 | 0 | 0 |

| Prüfung | Ergebnis |
|---|---|
| 624 Aufträge in 13 Durchgängen | Jeder genau einmal gestartet und beendet, alle Antworten vorhanden, keine Überschneidung im selben Raum oder zwischen Direktaufträgen |
| Speicher über 10 Durchgänge mit vier Plätzen | Hauptprozess 9,6 bis 9,7 MiB, Fenster 7,2 bis 7,9 MiB, 9.390 DOM-Knoten unverändert |
| 50 wartende Aufträge, einer mehr | Wird abgelehnt, die Nachricht wird nicht gespeichert. Profilstand lesen: 5 ms |
| Stopp bei vier laufenden | Nach 31 und 45 ms beendet, kein wartender Auftrag startet |
| Absturz mit vier laufenden und 20 wartenden | Alle 24 pausiert, nichts startet von selbst. Die 20 wartenden ließen sich fortsetzen |

### Dauerlauf mit vier gleichzeitigen Aufträgen

Der Lauf von `tests/stress/soak.mjs` dauerte 60 Minuten. Zu jedem Zyklus gehören jetzt zusätzlich vier Chatnachrichten in vier Räumen, die gleichzeitig beantwortet werden. Er umfasste 303 Zyklen mit 909 Direktaufträgen, 1.212 Chataufträgen, 303 Terminals, 303 Commits, 31 Klonen und 907 verlorenen Serverantworten. Er endete ohne Fehler. Alle 2.121 Aufträge stimmten mit der Datenbank überein.

| Median | 2. Viertel | Letztes Viertel |
|---|---:|---:|
| Offene Ressourcen im Hauptprozess | 3 | 3 |
| Handles des Hauptprozesses | 1.012 | 1.012 |
| Heap des Hauptprozesses | 12,6 MiB | 13,1 MiB |
| Hauptprozess gesamt | 213 MiB | 215 MiB |
| Kindprozesse | 3 | 3 |
| Prozessorzeit des Hauptprozesses | 4,3 % | 4,6 % |
| Heap des Fensters | 8,2 MiB | 8,6 MiB |
| **DOM-Knoten** | 2.384 | **2.384** |
| Listener | 309 | 309 |
| **Fenster gesamt** | 173 MiB | **200 MiB** |
| Profilstand lesen | 22 ms | 29 ms |

DOM-Knoten und Listener wachsen durch die gekürzte Seitenleiste nicht mehr mit den Aufträgen.

**Der Gesamtspeicher des Fensters wächst weiter langsam**, unter dieser Dauerlast um rund 50 MiB je Stunde. NEXUS hält dabei keine Daten fest. Ein Speicherabbild nach 100 und nach 300 Runden mit wechselnden Ansichten und Aufträgen zeigt:

| Speicher der Browser-Engine (`blink_gc`) | 100 Runden | 300 Runden |
|---|---:|---:|
| Lebende Objekte | 4,3 MiB | 3,9 MiB |
| Belegte Speicherseiten | 51 MiB | 65 MiB |

Chromium behält angebrochene Speicherseiten, auch nach simuliertem Speichermangel. Nach dem Neuladen des Fensters fiel der Wert im Dauerlauf von 203 auf 161 MiB. Ob das Wachstum nach vielen Stunden von selbst endet, ist nicht belegt.

### Berichtigung zu früheren Läufen

`page.waitForFunction` wartet in Playwright 1.66.1 nicht auf Promises. Die Skripte `soak.mjs` und `ui.mjs` haben deshalb an mehreren Stellen nicht gewartet, bis ein Auftrag beendet war. Die Datenprüfungen nach den Abstürzen lasen die Datenbank direkt und bleiben gültig. Beim dreistündigen Dauerlauf waren die Zustände der Aufträge nicht einzeln geprüft. Die Speicherwerte sind weiter aussagekräftig. Beide Skripte warten jetzt richtig, und der Dauerlauf vergleicht am Ende alle Aufträge mit der Datenbank.

## Auffälligkeiten

| Kennung | Priorität | Befund | Ursache und Empfehlung |
|---|---|---|---|
| D1 | P1, behoben | Lange Chats reagieren träge und brauchen viel Speicher. Ab etwa 5.000 Nachrichten ist es beim Tippen spürbar. | [ui/chats.tsx](../../ui/chats.tsx) zeichnet bei jedem Zeichen alle Nachrichten neu und sucht für jede Antwort die Bezugsnachricht in der ganzen Liste. Zuerst die Nachrichtenliste vom Eingabefeld trennen und Bezüge über eine Zuordnung nach ID auflösen. Danach nur sichtbare Nachrichten darstellen oder seitenweise laden. |
| D2 | P1, behoben | Eine Nachricht an vier Profile löste in einer Einzelmessung fünf Aktualisierungen aus. Jede lädt den ganzen Chat neu, auf Stufe 4 sind das 8,4 MiB. | Nur neue oder geänderte Nachrichten nachladen oder Aktualisierungen zusammenfassen. |
| D3 | P2, behoben | Leitstand und Graph lesen im Hauptprozess. Auf Stufe 4 ist er dabei 111 und 138 ms belegt. Der Graph überträgt 25,9 MiB, weil alle Nachrichtentexte enthalten sind. | Texte erst bei Auswahl laden. Alternativ in den vorhandenen Hintergrundprozess der Ergebnissuche verlagern. |
| D4 | P2, zurückgestellt | Eine Aufgabe mit sehr langem Verlauf wird langsamer. Bei 1.000 Beiträgen zu je 4.000 Zeichen dauert ein Speichervorgang 14 bis 22 ms. | Bei jeder Änderung wird die ganze Karte neu gespeichert. Für übliche Karten unkritisch. Bei Bedarf Verlauf getrennt ablegen, das wäre eine Migration. |
| D5 | P2, behoben | Geht nur die Antwort des Teamservers verloren, meldet NEXUS zuerst „nicht erreichbar“ und beim Wiederholen „Versionskonflikt“. Der Eintrag ist aber gespeichert. | Daten bleiben korrekt, der Hinweis ist missverständlich. Nach einem Abbruch zuerst abgleichen und den eigenen Eintrag erkennen. |

D1 und D2 sind mit D1a und D1b behoben, D3 mit M08b und D5 mit M08c. D4 ist offen. In der Abschlussmessung brauchte ein Speichervorgang mit 1.000 Beiträgen (3,9 MiB) 23 bis 27 ms, mit 250 Beiträgen rund 6 ms. Der Nutzer hat D4 am 30.12.2026 zurückgestellt. D4 steht als offene Leistungsoptimierung in der [Roadmap](../planung/ROADMAP.md#offene-leistungsoptimierung--d4-lange-kartenverläufe).

**Kein Befund.** Direkt nach dem Verlassen eines langen Chats sind dessen DOM-Knoten kurz noch vorhanden. Nach 1,5 Sekunden sind sie freigegeben. Eine erste Messung mit stetigem Anstieg lag an Elementverweisen der Testautomatisierung. Aus demselben Grund beginnt die Speichertabelle erst bei Durchlauf 5. Davor stand ein erhöhter Wert von 96.559 Knoten, der danach nicht wieder auftrat. Seine genaue Ursache wurde nicht untersucht.

## Grenzen und offene Punkte für M08

- **Die Abnahme auf macOS fehlt.** Die nötigen Schritte stehen in der [Übergabe](../uebergaben/M08.md#fehlende-abnahme-auf-macos).
- Das gepackte Windows-Programm startet mit dem Profil der Stufe 4 in 1,7 Sekunden und gibt Terminals frei (30 Terminals, 3 offene Ressourcen). Das Installationsprogramm wurde nicht ausgeführt, und der Dauerlauf lief nicht im gepackten Programm.
- Der längste Dauerlauf dauerte drei Stunden, der mit der Warteschlange eine Stunde. Mehrere Tage, Ruhezustand und Bildschirmsperre sind nicht geprüft.
- Die Speicherfreigabe nach dem Schließen eines Chats wurde im Fenster mit 2.500 Nachrichten geprüft, nicht mit 10.000.
- Verbindungsabbrüche sind über lokale Verbindungen nachgestellt. Echte Netzwechsel, Ruhezustand und die Anbieter-CLIs fehlen.
- Klonen und Abrufen liefen gegen lokale Repositorys, nicht über ein Netzwerk.
- Ein harter Absturz beendet den Prozess. Stromausfall und voller Datenträger gehören zu A05.
- Der Profilstand enthält weiterhin alle Aufträge. Das Lesen wird mit ihrer Zahl langsamer.
- Die Warteschlange ist mit einem nachgestellten Dienst gemessen, nicht mit echten Modellen.
- Ein einzelner Thread mit 5.000 Nachrichten braucht 34 ms je Aktualisierung, weil alle Bezüge verfolgt werden.

## Wiederholen

```sh
npm run test:stress
```

Einzeln nach dem Build: `node tests/stress/live.mjs` (Ansichten bei laufenden Änderungen), `node tests/stress/files.mjs` (große Ordner und Notizen), `node tests/stress/soak.mjs` (Dauerlauf), `node tests/stress/queue.mjs` (Warteschlange, auch Teil von `test:stress`).

Der Lauf von `test:stress` dauert etwa acht bis neun Minuten und belegt zeitweise deutlich über 1 GB Arbeitsspeicher. Die Skripte liegen unter `tests/stress/` und laufen nicht im Standardtest.

| Variable | Wirkung |
|---|---|
| `NEXUS_STRESS_FACTORS` | Stufen im Fenster, Vorgabe `1,2,4` |
| `NEXUS_STRESS_PROFILES` | Ordner mit vorbereiteten Profilen je Stufe für den Vergleich zweier Stände |
| `NEXUS_STRESS_ROUNDS` | Durchläufe für den Speicher, Vorgabe 30 |
| `NEXUS_STRESS_STREAMS` | Aufträge mit Verbindungsabbruch, Vorgabe 600, durch sechs teilbar |
| `NEXUS_SOAK_MINUTES`, `NEXUS_SOAK_PAUSE`, `NEXUS_SOAK_LOG` | Dauer des Dauerlaufs in Minuten (Vorgabe 3), Pause je Zyklus in ms, Datei für laufende Messwerte |
| `NEXUS_REPORT` | Datei für die Messwerte. Bei `test:stress` überschreibt sie jedes Skript, daher einzeln verwenden. |

Zeiten sind Messwerte und keine Testgrenzen. Der Test schlägt fehl bei verlorenen Datensätzen, falschen Zuständen, verbliebenen Prozessen oder dauerhaft wachsendem Speicher.
