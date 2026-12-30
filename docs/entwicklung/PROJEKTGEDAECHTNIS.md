# Projektgedächtnis mit Obsidian

GitHub ist die verbindliche Quelle der Entwicklung. Obsidian zeigt denselben Stand als verknüpfte Notizen auf dem eigenen Rechner und bietet Platz für private Gedanken. Der Weg führt von GitHub in den Vault, nicht zurück.

## Wer schreibt wo

| Ort | Inhalt | Wer |
|---|---|---|
| `docs/uebergaben/<KENNUNG>.md` auf GitHub | Protokoll einer Kennung, [Vorlage](../uebergaben/README.md) | Der zuständige Agent, auch ohne Zugriff auf den Vault |
| Zentrale Dokumente auf GitHub | Zusammengeführter Stand | Integrationsverantwortlicher |
| `Projektstände/`, `Git-Verlauf/` und `GitHub-Status.md` im Vault | Export aus Git, nicht bearbeiten | `scripts-vault.mjs`, `vault-sync.mjs` |
| `docs/agentenverlauf/<Agent>/` auf GitHub | Bereinigter Arbeitsverlauf eines Agenten | Der jeweilige Agent |
| `NEXUS-Chats/` im Vault | Private Chats, nur lokal, [Einrichtung](../../README.md#privates-chatarchiv-in-obsidian) | `chat-archive.mjs` |
| `Eigene Notizen/`, `Entscheidungen/`, `KI-Freigaben/` im Vault | Private Notizen | Nur der Besitzer des Vaults |

Kein Agent liest oder ändert private Notizen, außer der Besitzer beauftragt ihn ausdrücklich. Soll eine private Notiz Teil des Projekts werden, überträgt der Besitzer sie bereinigt in ein Dokument auf GitHub.

## Vault aktualisieren

Unter Windows übernimmt das nach einmaliger Einrichtung eine Aufgabe bei der Anmeldung und alle 15 Minuten. Sie liest alle Branches von GitHub und braucht keine Arbeitskopie. Einrichtung und Fehlersuche stehen im [README](../../README.md#github-nach-obsidian-unter-windows). `GitHub-Status.md` im Vault zeigt den Überblick.

Von Hand oder auf anderen Systemen aus einem Ordner mit aktuellem Stand:

```powershell
git fetch origin
node scripts-vault.mjs "C:\Pfad\NEXUS Vault" origin/main
```

Je Commit entsteht ein eigener Ordner unter `Projektstände/`. Vorhandene Dateien werden nie überschrieben. Wurde eine Exportdatei bearbeitet, bricht der Export mit ihrem Namen ab. Dann die Änderung nach `Eigene Notizen/` verschieben, die Exportdatei entfernen und erneut starten. Bereits Geschriebenes bleibt dabei erhalten.

Der Vault darf nicht in einem Git-Ordner liegen, der Export lehnt das ab. So gelangen private Notizen nicht versehentlich in einen Commit.

## Notizen für Modelle

Nur ein lokales Modell über Ollama oder LM Studio erhält einen selbst gewählten Ausschnitt, und nur in einem neuen Direktauftrag. Einzelheiten stehen in [SECURITY.md](../../SECURITY.md). Weiterer Zugriff ist geplant, siehe [OB02 bis OB09](../ki-agenten/FREEBUFF.md#obsidian-als-projektgedächtnis).
