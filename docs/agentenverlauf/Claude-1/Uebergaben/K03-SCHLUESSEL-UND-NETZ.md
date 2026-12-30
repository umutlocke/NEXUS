---
titel: "Übergabe an K03 bis K05 · Schlüssel und Netz"
typ: uebergabe
agent: Claude-1
chat: NEXUS 1
kennungen: [K03, K04, K05, M04]
status: offen
von: 2026-12-29
bis: 2026-12-29
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-1]
---

# Übergabe an K03 bis K05 · Schlüssel und Netz

Zurück zum [Index](../INDEX.md). Für Codex, siehe [Auftrag](../../../ki-agenten/AUFTRAG-CODEX.md). Grundlage: [M04](../Aufgaben/M04.md), [M05](../Aufgaben/M05.md), [M06](../Aufgaben/M06.md).

- Den Schlüssel nur innerhalb von `secrets.use` verwenden, einschließlich des Lesens der Antwort. Nicht zurückgeben, speichern oder an Prozesse weiterreichen.
- `hinterlegt` heißt, dass die Datei vorhanden ist. Es heißt nicht, dass der Anbieter den Schlüssel akzeptiert.
- Netzaufrufe laufen über `Providers.invoke`, prüfen dort `processes.guard()` und reichen das Abbruchsignal weiter. Sonst greift der Notstopp nicht.
- Antworten fremder Dienste mit Obergrenze lesen, Vorbild ist `limited` in `core/local.ts`.
- Der neue Anbieter darf nicht als lokal gelten. Sonst erhielte er Obsidian-Notizen.
- K05 braucht zusätzlich eine Bindung des Schlüssels an die Zieladresse.

**Offen:** Ein echter Aufruf ist kostenpflichtig und braucht die Freigabe des Benutzers.
