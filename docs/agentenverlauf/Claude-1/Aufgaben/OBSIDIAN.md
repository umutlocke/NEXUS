---
titel: "Obsidian-Anbindung und Projektgedächtnis"
typ: aufgabe
agent: Claude-1
chat: NEXUS 1
kennungen: [OB01, OB02]
status: abgeschlossen
von: 2026-12-29
bis: 2026-12-29
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-1]
---

# Obsidian-Anbindung und Projektgedächtnis

Zurück zum [Index](../INDEX.md). Ablauf: [Projektgedächtnis](../../../entwicklung/PROJEKTGEDAECHTNIS.md).

Entwickelt von Codex, in diesem Chat geprüft, abgesichert und integriert.

| Branch | Inhalt | Stand |
|---|---|---|
| `codex/obsidian` [0f908d6](https://github.com/umutlocke/NEXUS/commit/0f908d669031d4c05e9e2d650d47382dcc9ead90) · [[Git-Verlauf/0f908d669031]] | Export, Git-Chronik, Notizauswahl für lokale Modelle | Integriert mit [4cf06a8](https://github.com/umutlocke/NEXUS/commit/4cf06a8e0012698bfde84c82b71e02b7c42addd8) · [[Git-Verlauf/4cf06a8e0012]] |
| `codex/obsidian-sync` [a2669ba](https://github.com/umutlocke/NEXUS/commit/a2669bafd81f3083d16afd9381de69e68c8646f3) · [[Git-Verlauf/a2669bafd81f]] | Abgleich mit GitHub alle 15 Minuten unter Windows | Integriert mit [60802b4](https://github.com/umutlocke/NEXUS/commit/60802b4b3dc077ee26f2d460a1b84bc289c3b89b) · [[Git-Verlauf/60802b4b3dc0]] |
| `codex/obsidian-chats` [6d0fdfb](https://github.com/umutlocke/NEXUS/commit/6d0fdfbf4dc0e9c725a3ec5ce100796b17b088f6) · [[Git-Verlauf/6d0fdfbf4dc0]] | Lokales Archiv der Chats | **Nicht integriert.** Hier nur gelesen, nicht geprüft |

**Schutz:** Notizen gehen nur an Ollama oder LM Studio, nur in einem neuen Direktauftrag und nur mit dem Recht für Kontext. Der Hauptprozess prüft das unabhängig von der Oberfläche. Der Notiztext wird nicht gespeichert, die Antwort schon.

**Geprüft:** Export an einer Kopie des Vaults mit eigener Notiz. Es kamen 44 Dateien hinzu, dazu eine angehängte Zeile im Projektindex. Alles andere blieb unverändert. Ein zweiter Lauf änderte nichts, alle 2.099 internen Links waren gültig.

**Nicht geprüft:** Echtes lokales Modell, macOS.

**Chats bleiben privat.** Der Vault enthält jetzt auch Chatverläufe. Er gehört nicht in Git.
