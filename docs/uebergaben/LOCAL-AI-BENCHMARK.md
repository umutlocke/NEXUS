# LOCAL-AI-BENCHMARK · Lokale KI-Leistungsprüfung mit LM Studio und Qwen

Branch: `claude/local-ai-benchmark` · Ausgangspunkt: 6ef8df2
Vorschlag für den Status: teilweise. Die Bestandsaufnahme ist fertig, gemessen wurde noch nichts.
Bereit zur Integration: nein

**Es gibt noch keine Messwerte zur Modellleistung.** In Phase A wurde kein Modell geladen und keine Anfrage gestellt.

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
| 01.01.2027 | A | Bestandsaufnahme ohne Modellaufruf |

## Tests

**Phase A:** Build in Ordnung. 527 von 529 Standardtests bestanden. Zwei Tests in `worktrees.test.ts` überschritten im Gesamtlauf das Zeitlimit von 5 Sekunden, einzeln bestanden alle 14 dieser Datei. Das Verhalten ist bekannt und hängt nicht mit dieser Aufgabe zusammen.
