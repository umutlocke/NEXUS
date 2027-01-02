# LOCAL-AI-BENCHMARK · Lokale KI-Leistungsprüfung mit LM Studio und Qwen

Branch: `claude/local-ai-benchmark` · Ausgangspunkt: 6ef8df2, enthält `main` 751d0c0
Vorschlag für den Status: teilweise. Bestandsaufnahme, Benchmark und Prüfung der neuen Zeitlimits sind fertig. Die Messung mit dem echten Modell fehlt.
Bereit zur Integration: teilweise. Werkzeug, Tests und Dokumente ändern nichts am Programm und können übernommen werden. Messergebnisse folgen mit Phase C.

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

**Zweite Erfassung am selben Tag:** 13,0 GiB Arbeitsspeicher und 8,6 GiB Grafikspeicher frei. Windows konnte aber nur noch 6,2 GiB zusagen. Arbeitsspeicher und Auslagerungsdatei ergeben zusammen höchstens 33,8 GiB, und Programme reservieren mehr, als sie nutzen. Ist diese Grenze erreicht, scheitern Programme trotz freiem Arbeitsspeicher. Der Benchmark überwacht sie jetzt.

Freier Speicher schwankt mit den geöffneten Programmen. Der Benchmark erfasst ihn deshalb vor jedem Lauf neu.

### Lokale Dienste und Modelle

| Prüfpunkt | Befund |
|---|---|
| LM Studio | Installiert als Bionic 1.2.9 vom Hersteller LM Studio |
| Dienst auf Port 1234 | **Nicht erreichbar.** Bionic lief nicht |
| llama.cpp in LM Studio | 2.90.0 und 2.91.0 mit CUDA, dazu Vulkan und reine CPU |
| Ollama | 0.40.26 installiert, Dienst läuft nicht. Der Standardordner ist leer |
| Sprachmodelle | Qwen4-35B-A3B, Q4_K_M, GGUF in LM Studio und **Qwen3.5-9B, Q4_K_M, für Ollama** |
| Weitere Modelle | Nur ein mitgeliefertes Einbettungsmodell, für Aufträge ungeeignet |
| Vorgabe in LM Studio | 8.192 Token Kontext, Ladeschutz auf „high“ |

**Berichtigung:** Die erste Erfassung nannte nur das große Modell, weil sie nur die Standardordner durchsuchte. Qwen3.5-9B liegt im Ordner eines anderen Projekts des Nutzers. Den Hinweis gab der Nutzer.

### Qwen3.5-9B, Messziel für Phase C

Werte aus den Kopfdaten der Datei, der Speicherbedarf ist gerechnet.

| Anteil | Größe |
|---|---|
| Modell | 5,2 GiB |
| Bildteil, für Text nicht nötig | 0,9 GiB |
| Kontext, 16.384 Token | rund 0,5 GiB |
| Kontext, 32.768 Token für zwei Agenten | rund 1 GiB |
| Arbeitsbereich | geschätzt 0,5 bis 1 GiB |

Zusammen sind das etwa 7 bis 8 GiB. Frei waren 8,6 bis 9 GiB Grafikspeicher. Das Modell passt also voraussichtlich ganz auf die Grafikkarte, auch mit zwei Agenten, aber ohne große Reserve. Der Kontext braucht wenig Platz, weil nur jede vierte Schicht ihn vollständig speichert.

### Passt Qwen4-35B-A3B auf den Rechner?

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

### NEXUS-Anbindung, Stand 751d0c0

Geprüft am Code und mit der echten Funktion `localChat` gegen einen künstlichen Dienst. Weder LM Studio noch Ollama lief.

| Prüfpunkt | LM Studio | Ollama |
|---|---|---|
| Adresse | `127.0.0.1:1234` | `127.0.0.1:11434` |
| Namen mit Schrägstrich | Erlaubt, das vorhandene Modell ist damit wählbar | Erlaubt |
| Sichtbare Modelle | Nur geladene | Alle installierten lokalen Modelle |
| Denkstufen | Keine | Wenn das Modell sie meldet |
| Parallele Plätze und Kontext | Der Dienst meldet beides, NEXUS wertet es nicht aus | NEXUS gibt keinen Kontext vor. Ob Ollama lange Anfragen dann still kürzt, ist zu prüfen |

Der frühere Befund zu verworfenen Namen mit Schrägstrich ist seit LOCAL-MODELS behoben.

### Zeitlimits und Streaming

Die getrennten Grenzen arbeiten wie beschrieben: 180 Sekunden bis zur Antwort des Dienstes, 180 Sekunden bis zum ersten Text, 90 Sekunden Pause, 30 Minuten insgesamt. Laufende Ausgabe wird nicht mehr nach 180 Sekunden abgebrochen. Drei Schwächen bleiben, alle mit dem künstlichen Dienst nachgestellt:

| Nr. | Befund | Folge | Vorschlag |
|---|---|---|---|
| Z1 | **Denken zählt nicht als Fortschritt.** NEXUS bricht ab, auch wenn das Modell noch arbeitet. Bei LM Studio lässt sich Denken aus NEXUS nicht abschalten | Ein denkendes Modell hat 180 Sekunden bis zum ersten Wort. Bei 10 Token pro Sekunde sind das höchstens 1.800 Denktoken | Denktext getrennt zählen und mit eigener Obergrenze zulassen. Erst nach Messung entscheiden |
| Z2 | **Nach jedem Fehler fragt NEXUS dasselbe Modell nach 1 Sekunde erneut an**, auch nach Zeitüberschreitung oder Speichermangel. Gilt für Chats, Direktaufträge und Aufgaben ohne Ausfallprofil, Vorgabe ist eine Wiederholung | Ein überlastetes Modell bekommt sofort neue Last. Die Wartezeit verdoppelt sich auf bis zu 6 Minuten | Zeitüberschreitungen und gekürzte Antworten nicht wiederholen |
| Z3 | **Unklare Meldungen.** Eine am Kontextende gekürzte Antwort von LM Studio erscheint als „hat die Verbindung vor dem Ende der Antwort geschlossen“. Speichermangel erscheint als „nicht verfügbar oder Zugriff verweigert“ | Nutzer suchen den Fehler an der falschen Stelle | Kürzung bei `finish_reason: length` erkennen, Meldung für Serverfehler ergänzen |

Denktoken, die in 180 Sekunden höchstens möglich sind, gerechnet und ohne die Zeit zum Einlesen:

| Geschwindigkeit | 5 Token/s | 10 Token/s | 20 Token/s | 40 Token/s |
|---|---|---|---|---|
| Denktoken | 900 | 1.800 | 3.600 | 7.200 |

### Überlast und Speicherknappheit

| Fall | Verhalten von NEXUS | Nachweis |
|---|---|---|
| Mehr Aufträge als Plätze im Modell | Sie werden nacheinander beantwortet. Die Wartezeit zählt aber zum Zeitlimit von 180 Sekunden | `tests/local-overload.test.ts` |
| Wartender Auftrag überschreitet das Limit | Nur er bricht ab, der laufende schreibt zu Ende | ebenso |
| Speichermangel vor oder während der Antwort | Fehler, keine halbe Antwort, kein Text des Dienstes in der Meldung, Verbindung frei | ebenso |
| Kontext voll | Fehler statt unvollständiger Antwort | ebenso |
| Zwei Agenten bei zu wenig Speicher | **Nicht geprüft**, braucht ein echtes Modell | Phase C |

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
| Zeitphasen wie in NEXUS | Dieselben Regeln wie `core/local.ts`, Gleichheit der Grenzen durch einen Test gesichert | Offene Phasen zählen bis zum Abbruch |
| Zusagbarer Speicher | Windows | Nur unter Windows messbar |
| CPU, RAM | Node.js, ganzer Rechner | Andere Programme zählen mit, deshalb Leerlaufwert zum Vergleich |
| GPU, VRAM, Temperatur | `nvidia-smi`, ganze Grafikkarte | Ebenso |
| Zugriffe auf die SSD | Nicht erfasst | Bei diesem Modell wichtig, in Windows gesondert beobachten |

Jede Runde enthält 10 Aufgaben, Vorgabe sind 3 Runden. Berichtet werden Mediane. Eine Aufwärmanfrage zählt nicht mit. Temperatur und Startwert sind fest. Jede Anfrage beginnt mit einer neuen Kennung, damit LM Studio keine früheren Anfragen wiederverwendet.

### Schutz

- **Ohne den Schalter `--belastungstest-freigegeben` wird kein Modell angefragt.**
- Angesprochen wird ausschließlich `127.0.0.1:1234`. Das Skript lädt, entlädt und ändert nichts. Es prüft vor jeder Anfrage, ob das Modell noch geladen ist. So löst es kein automatisches Nachladen aus.
- Ein Spiel oder Vollbildprogramm verhindert den Start. Startet es später, bricht der Lauf nach höchstens etwa 5 Sekunden ab.
- Der Start ist auch gesperrt, wenn GPU oder CPU schon ausgelastet sind. Abgebrochen wird bei weniger als 1,5 GiB freiem oder zusagbarem Speicher oder ab 86 Grad an der Grafikkarte.
- Zwei Agenten sind erst nach einem vollständigen, fehlerfreien Lauf mit einem Agenten erlaubt, bei dem mindestens 3 GiB Arbeitsspeicher frei blieben. Für drei und vier gilt dasselbe jeweils mit einem weniger.
- Vom Modell geschriebener Code läuft in einem eigenen Prozess ohne Zugriff auf Dateien, Netz und weitere Programme. Ein gezielter Ausbruchsversuch wurde unter Node 26 blockiert.

**Nicht erkannt** wird ein Spiel im normalen Fenster, das erst während des Laufs startet. Bitte dann nicht spielen.

### Empfehlung aus Messwerten

Der Bericht nennt am Ende eine Agentenzahl. Eine Stufe gilt als geeignet, wenn:

- der Lauf vollständig und ohne Fehler war,
- kein Aufruf ein Zeitlimit von NEXUS überschritten hätte,
- mindestens 3 GiB Arbeitsspeicher und zusagbarer Speicher frei blieben,
- der gesamte Durchsatz mindestens 20 % über der vorigen Stufe lag,
- die Qualität höchstens um 0,1 sank.

Ohne Messung gibt es keine Empfehlung. Die Schwellen sind Startwerte und nach Phase C zu prüfen.

## Phase C: vollständiger Leistungstest für Beta 8

**Stand 02.01.2027: vorbereitet, wartet auf die Startfreigabe des Nutzers.** Bis dahin wird kein Modell geladen. Während der Messung pausieren alle anderen Agenten.

Gemessen wird Qwen3.5-9B, Q4_K_M, über **LM Studio**. Der frühere Plan mit Ollama entfällt, der Nutzer möchte LM Studio. Das große Modell passt nicht auf diesen Rechner und wird nicht gemessen.

Die vorhandene Datei gehört zu einem anderen Projekt. LM Studio braucht deshalb einen zweiten Verweis auf dieselbe Datei in seinem Modellordner (fester Link). Er kopiert nichts und lässt das Original unverändert. Die Kopfdaten zeigen ein gewöhnliches llama.cpp-Format. Ob LM Studio es lädt, zeigt erst der Versuch.

### Ablauf

`node tests/local-ai/session.mjs` prüft nur den Rechner. `--probelauf` übt alle Schritte mit einem künstlichen Dienst. Erst `--startfreigabe --modell <Kennung>` misst, mit `--kurz` nur eine Runde mit einem Agenten.

| Punkt des Auftrags | Messung |
|---|---|
| 1 Hardware | Prozessor, Arbeitsspeicher, freie Werte vor dem Start |
| 2 System im Leerlauf | 60 Sekunden ohne NEXUS und Modell |
| 3 NEXUS im Leerlauf | 60 Sekunden mit leerem Testprofil, CPU und Speicher aller NEXUS-Prozesse |
| 4 bis 6 Ein bis vier Agenten | Je 3 Runden mit 10 Aufgaben je Agent. Mehr als vier erlaubt NEXUS nicht |
| 7 bis 9 Auslastung, Tempo, erstes Token | Bei jedem Lauf, zwei Messpunkte je Sekunde |
| 10 Stabilität | Fehler, Zeitlimits, Temperatur. Abbruch eines laufenden Auftrags in NEXUS, danach muss das Modell wieder antworten |
| 11 Freigabe | Zeit bis zum Leerlaufwert nach jedem Lauf, nach Abbruch und nach dem Entladen |
| 12 Bedienbarkeit | NEXUS wird bei jedem Lauf laufend bedient: Ansicht wechseln, Daten lesen, Bildabstand, Aussetzer. Verglichen wird mit dem Leerlauf |
| Zusätzlich: echter Weg | Ein und zwei Chat-Aufträge durch Warteschlange und Zeitlimits von NEXUS |
| Zusätzlich: Kontext | 8.192 bis 131.072 Token: Ladezeit, Grafikspeicher, Lesetempo und ein versteckter Fakt in der Mitte |

Geladen wird für alle Läufe gleich: 32.768 Token Kontext, 4 Plätze, ganz auf der Grafikkarte. So unterscheiden sich die Läufe nur in der Zahl der Agenten.

### Schutz

- Die nächste Stufe beginnt nur nach einem fehlerfreien Lauf mit mindestens 3 GiB freiem Arbeitsspeicher. Am Tokenlimit der Prüfung gekürzte Antworten zählen als schwache Antwort, nicht als Ausfall.
- Abbruch bei weniger als 1,5 GiB freiem oder zusagbarem Speicher, ab 86 Grad oder bei einem Spiel. Danach wird das Modell entladen.
- NEXUS läuft mit einem eigenen Testprofil. Alle Anbieter außer LM Studio sind gesperrt, andere Netzadressen auch.
- Kontext und Plätze gelten nur für diesen Ladevorgang. Dauerhafte Einstellungen in LM Studio oder Windows ändert die Messung nicht.
- Ist in LM Studio schon ein Modell geladen, beginnt die Messung nicht. Einen Dienst, der vorher lief, beendet sie nicht.

### Geprüft, ohne Modell

| Prüfung | Ergebnis |
|---|---|
| Probelauf mit echtem NEXUS-Fenster und künstlichem Dienst | Alle Schritte vollständig, drei Aufträge fertig, einer wie vorgesehen abgebrochen |
| Vorgetäuschter Speichermangel im Lauf mit zwei Agenten | Abbruch, beide Anfragen beendet, Modell entladen |
| `npm test` | 945 bestanden, 11 übersprungen |
| Rechner am 02.01.2027 | 16,1 GiB Arbeitsspeicher, 14,4 GiB zusagbar und 9,8 GiB Grafikspeicher frei, CPU 6 % |

Die Ergebnisse landen in `tests/local-ai/ergebnisse/` und werden erst nach Durchsicht eingecheckt.

## Vorläufige Empfehlung

**Gerechnet, nicht gemessen.** Die endgültige Empfehlung folgt aus Phase C.

Annahmen: rund 10 GiB freier Grafikspeicher, etwa 0,6 GiB je Milliarde Parameter bei Q4_K_M, 8.192 Token Kontext je Agent. Der Platz für den Kontext hängt vom Modell ab und ist geschätzt.

| Modellgröße, Q4_K_M | Modell | Mit Kontext für 1 Agent | Für 2 Agenten | Erwartung |
|---|---|---|---|---|
| 8 Milliarden | 4,8 GiB | etwa 6,5 GiB | etwa 7,5 GiB | Passt ganz auf die Grafikkarte |
| 14 Milliarden | 8,4 GiB | etwa 10 GiB | etwa 11,5 GiB | Ein Agent sehr knapp, zwei passen nicht |
| Vorhandenes Qwen4-35B-A3B | 33,6 GiB | Nicht vollständig | Nicht vollständig | Läuft nur verteilt auf Grafikkarte, Arbeitsspeicher und SSD |

- **Modellgröße:** Für zwei Agenten ist die Klasse um 8 Milliarden Parameter am ehesten geeignet. Mit Qwen3.5-9B ist ein solches Modell vorhanden.
- **Quantisierung:** Q4_K_M als Ausgangspunkt. Bei 8 Milliarden Parametern wäre auch Q5 oder Q6 möglich.
- **Agentenanzahl:** Bis zur Messung bei einem Agenten bleiben, das ist auch die Vorgabe in NEXUS.

### Adaptive Parallelisierung

Vorschlag für NEXUS, noch nicht umgesetzt. Betroffen wären `core/queue.ts` und `core/local.ts`, das gehört vorher mit NEXUS 1 abgestimmt.

1. **Eigene Grenze für lokale Aufrufe.** Die heutige Einstellung 1 bis 4 gilt für alle Anbieter gemeinsam. Online-Aufträge brauchen keinen Grafikspeicher und sollten nicht mitgezählt werden.
2. **Nie mehr Aufrufe als Plätze.** LM Studio meldet die Zahl gleichzeitiger Anfragen je geladenem Modell. Weitere Aufträge warten dann in der Warteschlange von NEXUS, dort läuft ihr Zeitlimit noch nicht.
3. **Mit einem Agenten beginnen.** Ein zweiter kommt nur dazu, wenn eine Messung auf diesem Rechner ihn erlaubt.
4. **Sofort zurück auf einen** nach Zeitüberschreitung, Serverfehler oder bei weniger als 3 GiB freiem oder zusagbarem Speicher.
5. **Laufende Aufträge nie abbrechen**, nur neue zurückhalten.

### Zukünftige Hardware

Gerechnet mit denselben Annahmen, ohne Messung und ohne Preise.

| Ausbau | Was dadurch voraussichtlich möglich wird |
|---|---|
| 64 GB Arbeitsspeicher statt 32 | Das vorhandene Qwen-Modell passt samt Nachschlagetabelle in den Speicher. Das Nachladen von der SSD entfällt, der langsame Teil auf dem Prozessor bleibt |
| Grafikkarte mit 16 GB | 14 Milliarden Parameter mit zwei Agenten |
| Grafikkarte mit 24 GB | 14 Milliarden mit drei bis vier Agenten oder rund 30 Milliarden mit einem. Das vorhandene Qwen nur ohne Nachschlagetabelle und knapp |
| Grafikkarte mit 32 GB | Das vorhandene Qwen ohne Nachschlagetabelle mit Platz für mehrere Agenten |

**Reihenfolge:** Zuerst Phase C messen, dann entscheiden. Ohne Kauf und ohne Download steht mit Qwen3.5-9B ein passendes Modell bereit.

## Fehlende Voraussetzungen für echte Tests

| Voraussetzung | Stand |
|---|---|
| Beta-Upgrade-Abnahme bestanden | Teilweise. Unter Windows bestanden und in `main` 751d0c0. Offen sind macOS, der Installationsassistent und die Wiederholung mit dem aktuellen `main` durch Claude 2 |
| Ausdrückliche Freigabe des Nutzers für den Belastungstest | Erteilt am 01.01.2027, auf Wunsch des Nutzers auf den 02.01.2027 verschoben |
| Andere Agenten und große Programme pausieren | Offen. Beim Vorabcheck am 01.01.2027 war der Prozessor zu 64 % belegt, zusagbar waren 6,2 GiB Speicher |
| Startfreigabe für Phase C | Offen, Nutzer |
| Kein Spiel aktiv | Vor jedem Lauf zu prüfen |

## Verlauf

| Datum | Teilphase | Ergebnis |
|---|---|---|
| 01.01.2027 | A | Bestandsaufnahme ohne Modellaufruf, Commit b68dea3 |
| 01.01.2027 | B | Benchmark mit künstlichen Daten, geprüft gegen einen künstlichen Dienst |
| 01.01.2027 | B2 | Neue Zeitlimits, Streaming und Überlast geprüft, Empfehlungsregeln, zusagbarer Speicher |
| Offen | C | Messung mit echtem Modell, gesperrt bis zu Abnahme und Freigabe |

## Entscheidungen

| Anlass | Wahl und Begründung | Verworfen |
|---|---|---|
| Messweg | Eigene Anfrage an dieselbe Schnittstelle. NEXUS meldet keine Zeit bis zum ersten Token | `core/local.ts` erweitern, das gehört nicht zu dieser Aufgabe |
| Codebewertung | Ausführen in abgeschottetem Prozess. Testfälle zeigen echte Richtigkeit | Textvergleich |
| Fehlerhafte Antworten | Zählen bei der Qualität als 0, weil sie unbrauchbar sind | Aus dem Mittelwert streichen |
| Kontext bei zwei Agenten | Doppelten Kontext verlangen | 8.192 Token. Zwei lange Aufgaben könnten sich verdrängen |

## Gemeinsame Änderungen

Keine. Kein Code in `core`, `ui` oder `shared` geändert, keine Abhängigkeit, kein neuer Eintrag in `package.json`.

## Übergaben

- **Z2 und Z3** sind auf `claude/lokale-ki-fehler` behoben, Code in b95ccea460fb. Nach der Integration gelten die Zeilen Z2 und Z3 oben nur noch als Ausgangslage.
- **Z1 und die adaptive Parallelisierung** bleiben nach Absprache mit NEXUS 1 Empfehlungen. Z1 wird nach Phase C entschieden, `core/queue.ts` vor Beta 8 nicht geändert.
- **An Claude 2:** Zwei Tests in `tests/processes.test.ts` scheiterten bei belastetem Rechner zweimal nacheinander auf zwei Branches, „erkennt übrig gebliebene Prozesse …“ und „findet Nachkommen …“. Einzeln und bei ruhigem Rechner bestehen sie. Die Ursache ist nicht geklärt. Zu prüfen ist, ob die Prozessabfrage unter Last ausfällt und ob der Nutzer das erfährt.

## Tests

**Phase B2, Windows:** Build in Ordnung. Bei ruhigem Rechner bestanden 698 von 698 Standardtests, darunter 16 zu dieser Aufgabe, 6 davon neu. Ein früherer Lauf bei belastetem Rechner hatte 9 Fehler: sieben Git-Tests knapp über 5 Sekunden und die zwei oben genannten Prozess-Tests. Der Prüflauf ohne Freigabe las CPU, RAM, zusagbaren Speicher, GPU und VRAM aus, stellte keine Anfrage und endete richtig mit „LM Studio antwortet nicht auf Port 1234“.

**Phase B:** Build in Ordnung. 538 von 539 Standardtests bestanden, darunter alle 10 neuen. Ein Git-Test in `worktrees.test.ts` überschritt wieder das Limit von 5 Sekunden. Der Prüflauf ohne Freigabe auf dem echten Rechner las CPU, RAM, GPU und VRAM aus und endete richtig mit „LM Studio antwortet nicht auf Port 1234“.

**Nicht geprüft:** Verhalten mit echtem LM Studio, Spielerkennung mit einem echten Spiel, macOS und Linux.

**Phase A:** Build in Ordnung. 527 von 529 Standardtests bestanden. Zwei Tests in `worktrees.test.ts` überschritten im Gesamtlauf das Zeitlimit von 5 Sekunden, einzeln bestanden alle 14 dieser Datei. Das Verhalten ist bekannt und hängt nicht mit dieser Aufgabe zusammen.

## Quellen

LM Studio: [Modellliste](https://lmstudio.ai/docs/developer/rest/list), [gleichzeitige Anfragen](https://lmstudio.ai/docs/app/advanced/parallel-requests), [Dienst und automatisches Laden](https://lmstudio.ai/docs/developer/core/headless)
