---
titel: "Lokale KI-Leistungsprüfung"
typ: aufgabe
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: [LOCAL-AI-BENCHMARK]
aktualisiert: 2027-01-01
tags: [nexus, agentenverlauf, claude-3]
---

# Lokale KI-Leistungsprüfung

**Stand:** Bestandsaufnahme und Benchmark fertig auf `claude/local-ai-benchmark`, nicht in `main`. Mit einem echten Modell wurde noch nichts gemessen. Alles Weitere steht in der [Übergabedatei](../../../uebergaben/LOCAL-AI-BENCHMARK.md).

## Chronik, 01.01.2027

- Der Nutzer beauftragt Bestandsaufnahme, Benchmark und späteren Parallelbetrieb mit LM Studio und Qwen.
- [[Git-Verlauf/b68dea38b83e]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/b68dea38b83eeb5d65fe218e9877551a8eb66df8)) enthält die Bestandsaufnahme. Das einzige Qwen-Modell ist größer als der Arbeitsspeicher.
- Danach folgt der Benchmark mit künstlichen Daten und Schutz vor versehentlichem Start.

## Offen

- Beta-Upgrade-Abnahme und Freigabe des Nutzers für den Belastungstest.
- NEXUS verwirft Modellnamen mit Schrägstrich. Übergeben an NEXUS 1 und Freebuff 1.
