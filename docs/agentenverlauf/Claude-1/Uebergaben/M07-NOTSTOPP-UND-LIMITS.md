---
titel: "Übergabe an M07 · Notstopp und Verbrauchsgrenzen"
typ: uebergabe
agent: Claude-1
chat: NEXUS 1
kennungen: [M07, M05, K02]
status: abgeschlossen
von: 2026-12-29
bis: 2026-12-30
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-1]
---

# Übergabe an M07 · Notstopp und Verbrauchsgrenzen

Zurück zum [Index](../INDEX.md). Für die Rolle Claude 1, siehe [Auftrag](../../../ki-agenten/AUFTRAG-CLAUDE-1.md). Grundlage: [M05](../Aufgaben/M05.md), [Obsidian](../Aufgaben/OBSIDIAN.md).

- `signal.reason === 'halt'` kennzeichnet den Notstopp. Solche Arbeit nie von selbst wieder aufnehmen.
- Vor jedem Start aus der Warteschlange `guard()` aufrufen. Neue IPC-Kanäle, die Arbeit starten, in `starting` in `core/main.ts` eintragen.
- **Bekannte Lücke:** `track` in `core/usage.ts` kann Grenzen bei gleichzeitigen Starts überschreiten. Verbrauch vor dem Start reservieren.
- Der Text einer Obsidian-Notiz wird bewusst nicht gespeichert, auch nicht in Warteschlange oder Speicherpunkten.
- Neue Tabellen nur über `core/schema.ts`. Die endgültige Nummer vergibt der Integrationsverantwortliche.

**Abgeschlossen am 30.12.2026.** Alle Punkte sind umgesetzt, siehe [M07](../Aufgaben/M07.md). Die Schemanummer vergibt weiterhin die Integration.
