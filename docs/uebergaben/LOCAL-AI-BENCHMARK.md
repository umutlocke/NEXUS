# LOCAL-AI-BENCHMARK · Lokale KI-Leistungsprüfung mit LM Studio und Qwen

Branch: `claude/local-ai-benchmark` · Ausgangspunkt: 6ef8df2
Vorschlag für den Status: teilweise. Bestandsaufnahme und Benchmark sind fertig. Die Messung mit dem echten Modell fehlt.
Bereit zur Integration: nein, erst nach Phase C oder auf Wunsch des Nutzers

**Es gibt noch keine Messwerte zur Modellleistung.** Bisher wurde kein Modell geladen und keine Anfrage an ein Modell gestellt. Alle Tests des Benchmarks laufen gegen einen künstlichen Dienst.

## Bestandsaufnahme vom 01.01.2027

### Rechner

| Bauteil | Befund |
|---|---|
| Prozessor | Intel Core i7-14700KF, 20 Kerne, 28 Threads |
| Arbeitsspeicher | 31,8 GiB nutzbar, DDR4-3200, davon 17,0 GiB frei |
| Grafikkarte | NVIDIA GeForce RTX 5070, Treiber 610.88 |
| Grafikspeicher | 12.227 MiB, im Leerlauf 9,5 bis 9,9 GiB frei |
| Datenträger | NVMe-SSD, 954 GB frei |
| Auslagerungsdatei | 2 GiB |
| System | Windows 11 Pro |

Freier Speicher schwankt mit den geöffneten Programmen. Der Benchmark erfasst ihn deshalb vor jedem Lauf neu.

### Lokale Dienste und Modelle

| Prüfpunkt | Befund |
|---|---|
| LM Studio | Installiert als Bionic 1.2.9 vom Hersteller LM Studio |
| Dienst auf Port 1234 | **Nicht erreichbar.** Bionic lief nicht |
| llama.cpp in LM Studio | 2.90.0 und 2.91.0 mit CUDA, dazu Vulkan und reine CPU |
| Ollama | 0.40.26 installiert, Dienst läuft nicht, keine Modelle vorhanden |
| Sprachmodelle | **Genau eines:** Qwen4-35B-A3B, Q4_K_M, GGUF |
| Weitere Modelle | Nur ein mitgeliefertes Einbettungsmodell, für Aufträge ungeeignet |
| Vorgabe in LM Studio | 8.192 Token Kontext, Ladeschutz auf „high“ |

### Passt das Qwen-Modell auf den Rechner?

Die Werte stammen aus den Kopfdaten der Modelldatei, nicht aus einer Messung.

| Anteil | Größe |
|---|---|
| Expertenschichten | 18,7 GiB |
| Nachschlagetabelle für Wortfolgen | 13,1 GiB |
| Übrige Schichten, Ein- und Ausgabe | 1,8 GiB |
| **Gesamt** | **33,6 GiB** |

- Das Modell passt weder in den Grafikspeicher noch ganz in den Arbeitsspeicher.
- Frei waren zusammen rund 27 GiB. Ohne die Nachschlagetabelle werden etwa 20,5 GiB gebraucht, dazu Platz für den Kontext. Das kann knapp reichen, wenn LM Studio die Tabelle von der SSD liest. **Ob es das tut, ist nicht geprüft.**
- LM Studio hat ein erfolgreiches Laden am 30.12.2026 vermerkt. Mit welchen Einstellungen und wie schnell, ist daraus nicht ersichtlich.

### NEXUS-Anbindung

NEXUS spricht LM Studio fest über `127.0.0.1:1234` an. Die Modellliste kommt aus `/api/v1/models`, Antworten aus `/v1/chat/completions`.

| Einschränkung | Folge |
|---|---|
| **Namen mit Schrägstrich werden verworfen** | LM Studio führt das Modell als `qwen/qwen4-35b-a3b`. Der Namensfilter in `core/local.ts` lehnt das ab. **NEXUS zeigt das vorhandene Modell unter diesem Namen nicht an** |
| Nur geladene Modelle sichtbar | Das Modell muss vorher in LM Studio geladen werden |
| Festes Zeitlimit von 180 Sekunden | Gilt für die ganze Antwort samt Denkphase. Für ein teilweise ausgelagertes Modell womöglich zu kurz. Freebuff 1 bearbeitet die Zeitlimits |
| Keine Denkstufen bei LM Studio | Denken lässt sich aus NEXUS heraus nicht abschalten, obwohl die Modellvorlage einen Schalter dafür hat |
| Gekürzte Antworten gelten als Fehler | Bei 8.192 Token Kontext können lange Aufträge scheitern |
| Keine Zeitmessung je Token | NEXUS erfasst Dauer und Gesamttoken, nicht die Zeit bis zum ersten Token |
| Parallelität 1 bis 4, Vorgabe 1 | Seit [M07](M07.md). Direktaufträge laufen immer nacheinander, Chats und Aufgaben können parallel laufen |

Den Filter haben wir mit dem regulären Ausdruck aus `core/local.ts` geprüft, nicht mit laufendem Dienst. Umgehen lässt er sich vermutlich, wenn das Modell beim Laden eine Kennung ohne Schrägstrich erhält.

## Benchmark

Die Dateien liegen in `tests/local-ai/`: `tasks.mjs` mit Aufgaben und Bewertung, `measure.mjs` mit Zeit- und Lastmessung, `run.mjs` mit Ablauf und Bericht. Die zugehörigen Tests stehen in `tests/local-ai.test.ts`.

### Aufgaben

Alle Daten sind erfunden. Jede Antwort wird automatisch mit 0 bis 1 bewertet.

| Bereich | Aufgaben | Bewertung |
|---|---|---|
| Mathematik | 3 Rechenaufgaben | Zahl stimmt genau |
| Zusammenfassung | Bericht auf höchstens 50 Wörter kürzen | 60 % genannte Fakten, 20 % Länge, 20 % keine erfundenen Zahlen |
| Klassifizierung | 10 Nachrichten in 4 Gruppen | Anteil richtiger Zuordnungen |
| Programmierung | 2 JavaScript-Funktionen | Anteil bestandener Testfälle |
| Langer Text | Bericht über 60 Tage, rund 10.000 Zeichen, mit späterer Korrektur | 3 Fragen |
| Aufgabenverteilung | Aufgaben nach Fähigkeit und Obergrenze verteilen, kürzeste Gesamtdauer bestimmen | Anteil gültiger Zuordnungen, Zahl stimmt genau |

Die Bewertung der Zusammenfassung ist nur eine Näherung. Stil und Verständlichkeit müssen Menschen beurteilen, die Antworten stehen dafür im Ergebnis.

### Messwerte

| Wert | Quelle | Grenze |
|---|---|---|
| Zeit bis zum ersten Token | Erstes Stück des Datenstroms, auch aus der Denkphase | Enthält die Übertragung innerhalb des Rechners |
| Zeit bis zum ersten Text | Erstes sichtbares Stück der Antwort | Keine |
| Antwortzeit | Anfrage bis letztes Stück | Laden des Modells zählt nicht, das geschieht vorher |
| Token pro Sekunde | Gemeldete Ausgabetoken geteilt durch die Ausgabezeit | Fehlt die Meldung, steht „nicht messbar“ |
| CPU, RAM | Node.js, ganzer Rechner | Andere Programme zählen mit, deshalb Leerlaufwert zum Vergleich |
| GPU, VRAM, Temperatur | `nvidia-smi`, ganze Grafikkarte | Ebenso |
| Zugriffe auf die SSD | Nicht erfasst | Bei diesem Modell wichtig, in Windows gesondert beobachten |

Jede Runde enthält 10 Aufgaben, Vorgabe sind 3 Runden. Berichtet werden Mediane. Eine Aufwärmanfrage zählt nicht mit. Temperatur und Startwert sind fest. Jede Anfrage beginnt mit einer neuen Kennung, damit LM Studio keine früheren Anfragen wiederverwendet.

### Schutz

- **Ohne den Schalter `--belastungstest-freigegeben` wird kein Modell angefragt.**
- Angesprochen wird ausschließlich `127.0.0.1:1234`. Das Skript lädt, entlädt und ändert nichts. Es prüft vor jeder Anfrage, ob das Modell noch geladen ist. So löst es kein automatisches Nachladen aus.
- Ein Spiel oder Vollbildprogramm verhindert den Start. Startet es später, bricht der Lauf nach höchstens etwa 5 Sekunden ab.
- Der Start ist auch gesperrt, wenn GPU oder CPU schon ausgelastet sind. Abgebrochen wird bei weniger als 1,5 GiB freiem Arbeitsspeicher oder ab 86 Grad an der Grafikkarte.
- Zwei Agenten sind erst nach einem vollständigen, fehlerfreien Lauf mit einem Agenten erlaubt, bei dem mindestens 3 GiB Arbeitsspeicher frei blieben. Für drei und vier gilt dasselbe jeweils mit einem weniger.
- Vom Modell geschriebener Code läuft in einem eigenen Prozess ohne Zugriff auf Dateien, Netz und weitere Programme. Ein gezielter Ausbruchsversuch wurde unter Node 26 blockiert.

**Nicht erkannt** wird ein Spiel im normalen Fenster, das erst während des Laufs startet. Bitte dann nicht spielen.

## Anleitung für Phase C

**Erst nach bestandener Beta-Abnahme und Freigabe durch den Nutzer.**

1. Bionic öffnen und den lokalen Dienst auf Port 1234 starten. Ob Bionic dieselbe Schnittstelle wie LM Studio anbietet, ist noch zu bestätigen.
2. Das Modell mit **16.384 Token Kontext** und **2 gleichzeitigen Anfragen** laden. Der Kontext kann zwischen den Agenten geteilt sein. Diese Werte gelten nur für das Laden, die Vorgaben bleiben unverändert.
3. Beim Laden nach Möglichkeit die Kennung `qwen4-35b-a3b` ohne Schrägstrich vergeben, damit auch NEXUS das Modell findet.
4. Prüfen, noch ohne Modellaufruf: `node tests/local-ai/run.mjs`
5. Ein Agent: `node tests/local-ai/run.mjs --belastungstest-freigegeben`
6. Zwei Agenten: `node tests/local-ai/run.mjs --agenten 2 --belastungstest-freigegeben`

Die Ergebnisse landen als JSON und Markdown in `tests/local-ai/ergebnisse/` und werden erst nach Durchsicht eingecheckt.

Die Messung stellt die gleiche Art von Anfrage wie NEXUS, läuft aber nicht durch `core/local.ts`. So bleibt sie unabhängig von den Zeitlimits, an denen Freebuff 1 arbeitet. Ein Durchlauf in NEXUS selbst gehört als letzter Schritt zu Phase C.

## Vorläufige Empfehlung

**Gerechnet, nicht gemessen.** Die endgültige Empfehlung folgt aus Phase C.

Annahmen: rund 10 GiB freier Grafikspeicher, etwa 0,6 GiB je Milliarde Parameter bei Q4_K_M, 8.192 Token Kontext je Agent. Der Platz für den Kontext hängt vom Modell ab und ist geschätzt.

| Modellgröße, Q4_K_M | Modell | Mit Kontext für 1 Agent | Für 2 Agenten | Erwartung |
|---|---|---|---|---|
| 8 Milliarden | 4,8 GiB | etwa 6,5 GiB | etwa 7,5 GiB | Passt ganz auf die Grafikkarte |
| 14 Milliarden | 8,4 GiB | etwa 10 GiB | etwa 11,5 GiB | Ein Agent sehr knapp, zwei passen nicht |
| Vorhandenes Qwen4-35B-A3B | 33,6 GiB | Nicht vollständig | Nicht vollständig | Läuft nur verteilt auf Grafikkarte, Arbeitsspeicher und SSD |

- **Modellgröße:** Für zwei Agenten ist die Klasse um 8 Milliarden Parameter am ehesten geeignet. Ein solches Modell ist nicht vorhanden und wurde nicht geladen.
- **Quantisierung:** Q4_K_M als Ausgangspunkt. Bei 8 Milliarden Parametern wäre auch Q5 oder Q6 möglich.
- **Agentenanzahl:** Bis zur Messung bei einem Agenten bleiben, das ist auch die Vorgabe in NEXUS.

## Fehlende Voraussetzungen für echte Tests

| Voraussetzung | Stand |
|---|---|
| Beta-Upgrade-Abnahme bestanden | Offen. Auf GitHub liegt noch kein Ergebnis |
| Ausdrückliche Freigabe des Nutzers für den Belastungstest | Offen |
| LM-Studio-Dienst gestartet, Modell geladen | Offen, macht der Nutzer selbst |
| Kein Spiel aktiv | Vor jedem Lauf zu prüfen |

## Verlauf

| Datum | Teilphase | Ergebnis |
|---|---|---|
| 01.01.2027 | A | Bestandsaufnahme ohne Modellaufruf, Commit b68dea3 |
| 01.01.2027 | B | Benchmark mit künstlichen Daten, geprüft gegen einen künstlichen Dienst |
| Offen | C | Messung mit echtem Modell, gesperrt bis zu Abnahme und Freigabe |

## Entscheidungen

| Anlass | Wahl und Begründung | Verworfen |
|---|---|---|
| Messweg | Eigene Anfrage an dieselbe Schnittstelle. NEXUS meldet keine Zeit bis zum ersten Token | `core/local.ts` erweitern, daran arbeitet Freebuff 1 |
| Codebewertung | Ausführen in abgeschottetem Prozess. Testfälle zeigen echte Richtigkeit | Textvergleich |
| Fehlerhafte Antworten | Zählen bei der Qualität als 0, weil sie unbrauchbar sind | Aus dem Mittelwert streichen |
| Kontext bei zwei Agenten | Doppelten Kontext verlangen | 8.192 Token. Zwei lange Aufgaben könnten sich verdrängen |

## Gemeinsame Änderungen

Keine. Kein Code in `core`, `ui` oder `shared` geändert, keine Abhängigkeit, kein neuer Eintrag in `package.json`.

## Übergaben

- **An NEXUS 1 und Freebuff 1:** Der Namensfilter `valid` in `core/local.ts` verwirft Kennungen mit Schrägstrich, und solche Namen sind in LM Studio üblich. Bitte beim nächsten Eingriff zulassen und testen. Ich ändere die Datei auftragsgemäß nicht.
- **An Freebuff 1:** Messwerte für sinnvolle Zeitlimits gibt es erst nach Phase C.

## Tests

**Phase B:** Build in Ordnung. 538 von 539 Standardtests bestanden, darunter alle 10 neuen. Ein Git-Test in `worktrees.test.ts` überschritt wieder das Limit von 5 Sekunden. Der Prüflauf ohne Freigabe auf dem echten Rechner las CPU, RAM, GPU und VRAM aus und endete richtig mit „LM Studio antwortet nicht auf Port 1234“.

**Nicht geprüft:** Verhalten mit echtem LM Studio, Spielerkennung mit einem echten Spiel, macOS und Linux.

**Phase A:** Build in Ordnung. 527 von 529 Standardtests bestanden. Zwei Tests in `worktrees.test.ts` überschritten im Gesamtlauf das Zeitlimit von 5 Sekunden, einzeln bestanden alle 14 dieser Datei. Das Verhalten ist bekannt und hängt nicht mit dieser Aufgabe zusammen.

## Quellen

LM Studio: [Modellliste](https://lmstudio.ai/docs/developer/rest/list), [gleichzeitige Anfragen](https://lmstudio.ai/docs/app/advanced/parallel-requests), [Dienst und automatisches Laden](https://lmstudio.ai/docs/developer/core/headless)
