---
titel: "Übergabe an J09 · Git-Grenzen und Worktrees"
typ: uebergabe
agent: Claude-1
chat: NEXUS 1
kennungen: [J09, J08, M06]
status: offen
von: 2026-12-29
bis: 2026-12-29
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-1]
---

# Übergabe an J09 · Git-Grenzen und Worktrees

Zurück zum [Index](../INDEX.md). Für Freebuff 1, siehe [Auftrag](../../../ki-agenten/AUFTRAG-FREEBUFF-1.md). Grundlage: [M06](../Aufgaben/M06.md), [Integration](../Aufgaben/INTEGRATION.md).

- **Sperre:** `repository` und `requireOwnData` lehnen Git-Daten außerhalb des Projektordners ab. Genau so arbeitet `git worktree`. Die Ausnahme muss eng sein und vor der Umsetzung abgestimmt werden.
- Jede öffentliche Git-Funktion ruft zuerst `inspect` auf, mit `'writes'` oder `'network'` je nach Wirkung.
- Git nur über `gitProgram` starten, Prozesse nur über `processes.spawn`.
- Neue Einträge der Git-Konfiguration, die Programme oder Ziele festlegen, sperren und in `tests/hostile-git.test.ts` angreifen.
- J09 löst keine Konflikte. Das ist J08.
