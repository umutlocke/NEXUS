---
titel: "Entscheidungen von Claude-1"
typ: entscheidungen
agent: Claude-1
chat: NEXUS 1
kennungen: [N01, M03, M04, M05, M06, J07, OB01]
status: laufend
von: 2026-12-28
bis: 2026-12-29
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-1]
---

# Entscheidungen von Claude-1

Zurück zum [Index](INDEX.md). „Benutzer“ heißt: ausdrücklich so entschieden. Alles andere sind technische Entscheidungen dieses Chats.

## Rechte und Anbieter · 28.12.

| Entscheidung | Begründung | Verworfen |
|---|---|---|
| CLI-Fähigkeiten mit der Hilfe vergleichen ([N01](Aufgaben/N01.md), Q3) | Geprüft wird genau das, was NEXUS verwendet | Feste Mindestversion, da sie gepflegt werden müsste |
| Bei Anbieterfehlern nur feste Texte zeigen | Originalmeldungen können Pfade, Kontodaten oder Inhalte enthalten | Originaltext anzeigen oder speichern |
| Delegationsrecht bleibt bei bestehenden Positionen auf „verboten“ (S1) | Ein bewusstes Verbot ist nicht vom Standardwert zu unterscheiden | Automatisch lockern |
| Werkzeuge von Codex vollständig abschalten (S2) | NEXUS vergibt Dateirechte selbst. Ein Bildwerkzeug las Dateien außerhalb des Arbeitsordners | Nur auf die schreibgeschützte Umgebung vertrauen |
| Aufträge ohne Profil fragen immer nach (S3) | Benutzer. Ohne Profil gibt es keine Position mit Rechten | Stillschweigend starten |

## Daten und Schlüssel · 29.12.

| Entscheidung | Begründung | Verworfen |
|---|---|---|
| Schemaversion in `PRAGMA user_version`, Änderungen in einer Transaktion ([M03](Aufgaben/M03.md)) | Ein Fehler lässt das alte Profil bytegleich zurück | Einzelne Änderungen ohne gemeinsame Rücknahme |
| Wiederherstellung immer in einen neuen Ordner | Das aktive Profil kann nicht beschädigt werden | Über das aktive Profil schreiben |
| Schlüssel als verschlüsselte Dateien, in SQLite nur Verweise ([M04](Aufgaben/M04.md)) | Kein Schlüssel in Datenbank, Sicherung, Export oder Oberfläche | Verschlüsselt in der Datenbank |
| Adapter erhalten Schlüssel nur innerhalb von `secrets.use` | Fehler lassen sich bereinigen, der Schlüssel wird nicht weitergereicht | Schlüssel zurückgeben |
| Nach dem Löschen `VACUUM` | `secure_delete` allein ließ Textreste in der Datei | Nur `secure_delete` |

## Notstopp und fremde Inhalte · 29.12.

| Entscheidung | Begründung | Verworfen |
|---|---|---|
| Alle Programme laufen über ein Prozessverzeichnis ([M05](Aufgaben/M05.md)) | Notstopp und Prüfung nach einem Absturz erfassen jeden Prozess | Suche nur nach gespeicherter Prozess-ID, sie übersieht Kindprozesse |
| Sperre gilt über den Neustart, Aufheben nur durch den Benutzer | Ein Neustart darf Arbeit nicht unbemerkt fortsetzen | Automatisches Aufheben |
| Benutzerterminals laufen beim Notstopp weiter | Sie gehören dem Benutzer | Alles beenden |
| Git-Konfiguration eines Projekts vor jeder Aktion prüfen ([M06](Aufgaben/M06.md)) | Sie kann Programme starten | Nur bekannte Projekte zulassen |
| Git-Daten außerhalb des Projekts sperren | Sie umgehen die Projektgrenze | Zulassen. Folge: J09 braucht einen eigenen Entwurf |

## Zusammenarbeit und Integration · 29.12.

| Entscheidung | Begründung | Verworfen |
|---|---|---|
| Eigener Worktree statt gemeinsamer Ordner | Eine Kollision mit Codex in derselben Datei | Im gemeinsamen Ordner weiterarbeiten |
| Keine pauschal erhöhten Testzeitlimits | Benutzer. Langsame Testvorbereitung verkürzen | 20 Sekunden für ganze Dateien, galt nur vorübergehend |
| Netzlogik aus J07 in `core/git-remote.ts` behalten, M06 dort einbauen ([Integration](Aufgaben/INTEGRATION.md)) | Klare Aufteilung ohne Verlust des Schutzes | J07 oder M06 bevorzugen |
| Push an das tatsächliche Ziel binden, mehrere Ziele ablehnen | Bestätigt wird genau das, was geschieht | Nur die Abrufadresse zeigen |
| Aufgabenbranches und Pull Requests, zentrale Dokumente nur bei der Integration ändern | Sechs Agenten erzeugen sonst bei jedem Merge Konflikte | Direkter Push auf `main`, wie bis M06 üblich |
| Schemanummer vergibt der Integrationsverantwortliche | Mehrere Branches könnten dieselbe Nummer verwenden | Jeder Agent erhöht selbst |
| Übernahme ohne macOS arm64 | Benutzer, nach zwei Versuchen ohne Rechner. Als offener Punkt festgehalten | Weiter warten |

## Obsidian · 29.12.

| Entscheidung | Begründung | Verworfen |
|---|---|---|
| GitHub ist die Quelle, der Vault eine Ansicht ([Obsidian](Aufgaben/OBSIDIAN.md)) | Benutzer. Externe Agenten haben keinen Zugriff auf den Vault | Notizen in beide Richtungen abgleichen |
| Vault innerhalb eines Git-Ordners ablehnen | Private Notizen könnten in einen Commit gelangen | Nur in der Anleitung warnen |
| Notizen mit versteckten Zeichen ablehnen | Gesendet wird nur, was sichtbar ist | Zeichen still entfernen |
| Relative Links zwischen Dokumenten, Vault-Links nur für Commits | Funktioniert auf GitHub und in jedem exportierten Stand. Gleichnamige Dateien mehrerer Stände wären sonst mehrdeutig | Nur Vault-Links |
