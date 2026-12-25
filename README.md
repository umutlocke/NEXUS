# NEXUS

Multi-Agent Operating Workspace

**0.3.0 · Entwicklungsstand für Windows** — In diesem vorbereiteten Ordner [NEXUS.cmd](NEXUS.cmd) doppelklicken. Nach Änderungen am Code mit `npm start` neu bauen. Für einen frischen Checkout gilt die Anleitung unten.

![Desktop mit Anbieterstatus bei der Windows-Abnahme](Vorschau.png)

Lokaler Desktop-Arbeitsplatz für nachvollziehbare KI-Aufträge. Erster Meilenstein ist ein Entwurf mit unabhängiger Prüfung. Die vollständige Zielbeschreibung steht in [PROJECT_SPEC.md](PROJECT_SPEC.md).

- [Umsetzung und Abnahme](UMSETZUNG.md)
- [Architektur und Datenmodell](ARCHITECTURE.md)
- [Entwicklungsplan](ROADMAP.md)
- [Sicherheitsgrenzen](SECURITY.md)
- [Änderungen](CHANGELOG.md)

## So öffnest du NEXUS unter Windows

1. Öffne den Ordner **NEXUS** im Explorer. Dort liegen diese Anleitung und **NEXUS.cmd**.
2. Doppelklicke auf **NEXUS.cmd**. Wenn Windows Dateiendungen ausblendet, erkennst du den Starter am Typ „Windows-Befehlsdatei“.
3. Warte, bis die Verbindungen geprüft sind. Wähle **Direkt** für einen Anbieter oder **Review** für Entwurf und Prüfung. Die Eingabe unten ist für deine Aufträge.

Für den vorbereiteten Ordner sind keine Installationsbefehle nötig. Bei einer frischen Kopie von GitHub zuerst die folgenden Installationsschritte ausführen. Die App benötigt zur Laufzeit kein GitHub-Konto.

Während einer Antwort erscheint je nach Anbieter eine Live-Vorschau. Der Verlauf enthält nur abgeschlossene Nachrichten. Mit **Auftrag stoppen** kannst du den laufenden KI-Auftrag abbrechen. Eigene Terminal-Tabs laufen dabei weiter.

## Den ersten Agenten einrichten

1. Links **Agenten verwalten** öffnen. Unter **Positionen** eine Funktion wie „Entwicklung“ anlegen.
2. Unter **Profile** einen Namen eingeben, etwa „Atlas“. Position und Anbieter wählen. Optional kurze Rollenhinweise ergänzen und **Profil anlegen** anklicken.
3. Das Fenster schließen und im Anbieterfeld des neuen Auftrags das Profil auswählen. **Standard** verwendet den Anbieter ohne zusätzliches Profil. Beim Review sind die beiden Profile getrennt auswählbar.
4. Zum Umbesetzen ein vorhandenes Profil öffnen und die Position wechseln oder **Ohne Position** wählen. Änderungen speichern. Einer Position können mehrere Profile zugeordnet sein. Nur zugeordnete Profile erscheinen bei neuen Aufträgen.

## Ein Gespräch fortsetzen

1. Im Verlauf einen abgeschlossenen Auftrag öffnen und **Gespräch fortsetzen** wählen.
2. Die Nachrichten anhaken, die für die Folgefrage nötig sind. Die Auswahl ist zunächst leer. Bis zu 48.000 Zeichen können übernommen werden.
3. Die neue Frage eingeben. Im Direktmodus gehen Frage und Auswahl an den bisherigen Anbieter, beim Review an beide Anbieter. Es gelten die aktuell angemeldeten CLI-Konten.
4. **Folgefrage senden** wählen. Im Verlauf entsteht ein neuer Eintrag. Über **Ursprung öffnen** gelangst du zurück. So lassen sich mehrere Varianten ausprobieren, ohne eine frühere Antwort zu überschreiben.

Nur die ausgewählten Nachrichten aus diesem einen Auftrag werden mitgeschickt. Frühere Profilnamen und Rollenhinweise bleiben bei Folgefragen erhalten. Für aktualisierte Profile einen neuen Auftrag starten. Ältere Aufträge und andere Gesprächszweige bleiben lokal.

## Das Terminal in der App verwenden

Oben **Terminal** wählen, zum Beispiel **Windows PowerShell** auswählen und auf **Neues Terminal** klicken. Die Shell startet im Projektordner. Gib zum Ausprobieren `git status -sb` ein und drücke die Eingabetaste. Mit **Zum Auftrag** kehrst du zurück. Der Tab bleibt aktiv. Das × am Tab beendet die Sitzung.

Die Shell hat deine Benutzerrechte. Verwende für Neuinstallationen und Neustarts die externe PowerShell bei geschlossener App.

## Wo gebe ich npm-Befehle ein?

Das ist für eine frische Kopie oder Änderungen am Programm relevant. Öffne den Projektordner im Explorer. Klicke oben in die Adresszeile, tippe `powershell` und drücke die Eingabetaste. Es öffnet sich ein Terminal im richtigen Ordner. Prüfe mit `Test-Path .\package.json`, ob dort **True** erscheint.

Nach Änderungen reicht `npm.cmd start` zum Bauen und Starten. Für eine frische Kopie mit installierter Node.js-Version 26 und Git jede Zeile einzeln in PowerShell ausführen.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd start
```

Der erste Befehl installiert die Pakete anhand der Sperrdatei. Der zweite startet die automatischen Tests ohne Modellanfragen. Der dritte öffnet NEXUS.

## Entwicklungsstart auf macOS

Node.js 26 mit npm und Git installieren. Im Repository nacheinander ausführen.

```sh
npm ci
npm test
npm start
```

Der Desktop startet auch ohne angemeldete Anbieter. Für Online-Aufträge zuerst die gewünschte CLI separat anmelden. Details und Testschritte stehen im Umsetzungsprotokoll. Die macOS-Abnahme ist offen.
