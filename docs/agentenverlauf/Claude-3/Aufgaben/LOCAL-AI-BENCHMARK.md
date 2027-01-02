---
titel: "Lokale KI-Leistungsprüfung"
typ: aufgabe
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: [LOCAL-AI-BENCHMARK]
aktualisiert: 2027-01-02
tags: [nexus, agentenverlauf, claude-3]
---

# Lokale KI-Leistungsprüfung

**Stand:** Bestandsaufnahme und Benchmark fertig in `main`. Der vollständige Testablauf für Beta 8 ist auf `claude/local-ai-benchmark` vorbereitet. Mit einem echten Modell wurde noch nichts gemessen. Alles Weitere steht in der [Übergabedatei](../../../uebergaben/LOCAL-AI-BENCHMARK.md).

## Chronik, 01.01.2027

- Der Nutzer beauftragt Bestandsaufnahme, Benchmark und späteren Parallelbetrieb mit LM Studio und Qwen.
- [[Git-Verlauf/b68dea38b83e]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/b68dea38b83eeb5d65fe218e9877551a8eb66df8)) enthält die Bestandsaufnahme. Das einzige Qwen-Modell ist größer als der Arbeitsspeicher.
- Danach folgt der Benchmark mit künstlichen Daten und Schutz vor versehentlichem Start.
- Nach dem gemeinsamen Arbeitsauftrag vor Beta 8 prüft [[Git-Verlauf/ace92e41bde8]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/ace92e41bde84cf414d5427389593a8ddfdd27f2)) die neuen Zeitlimits, Streaming und Überlast. Drei Schwächen sind belegt und übergeben: Denken zählt nicht als Fortschritt, Fehler lösen sofort eine Wiederholung aus, zwei Meldungen sind unklar.
- Dabei fiel auf, dass Windows auf diesem Rechner weniger Speicher zusagen kann, als frei ist. Der Benchmark überwacht das jetzt.
- Der Nutzer wies auf ein zweites Modell hin. Die erste Bestandsaufnahme hatte es übersehen, weil sie nur die Standardordner durchsuchte.

## 02.01.2027

- Der Nutzer beauftragt den vollständigen Leistungstest für Beta 8 mit zwölf Punkten, über LM Studio und erst nach ausdrücklicher Startfreigabe. Der Ablauf ist gebaut und ohne Modell geprobt.

## Offen

- Belastungstest mit Qwen3.5-9B über LM Studio. Vorbereitet, wartet auf die Startfreigabe des Nutzers.
- Denken als Fortschritt werten (Z1), Entscheidung nach der Messung. Die beiden anderen Schwächen sind behoben, auch in `main`.
- Erledigt durch LOCAL-MODELS: NEXUS erkennt Modellnamen mit Schrägstrich.
