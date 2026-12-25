# Architekturentscheidungen

## 007 · Position, Profil und historische Besetzung

Die Tabelle positions enthält frei definierte Funktionen. In agents hat ein Profil keine oder genau eine Position. Mehrere Profile dürfen dieselbe Position verwenden. Die Auswahl für einen neuen Auftrag erfolgt je Anbieter. Das Hauptprogramm übernimmt die zugehörigen Profile mit Positionsnamen und Rollenhinweisen als Kopie in run_agents innerhalb der Auftragstransaktion. Die Historie zeigt diese Kopie. Bei Folgefragen wird dieselbe Besetzung verwendet. Gültige ältere Aufträge ohne Profil bleiben unverändert.

Das Harness setzt die Hinweise nur vor die Anfrage des jeweiligen Profils. Der Review erhält als zu prüfende Daten die Aufgabe und den tatsächlichen Entwurf. Die Position vergibt keine zusätzlichen Werkzeuge. Die derzeitige Zuordnung über die Anbieterkennung setzt maximal einen Aufruf pro Anbieter und Auftrag voraus.

## 006 · Fortsetzung mit expliziter Auswahl

NEXUS startet pro Folgefrage eine frische CLI-Anfrage. Damit ist der mitgesendete Gesprächskontext unabhängig vom Sitzungsformat eines Anbieters. Die Tabelle continuations verknüpft einen Folgeauftrag mit genau einem Ursprung und einer Liste gewählter Absender. Die Kombination aus Lauf und Absender ist im aktuellen Zweischrittmodell eindeutig. Für längere Gruppenchats müssen einzelne Nachrichten eigene IDs erhalten.

Der Hauptprozess prüft den Ursprung und erstellt Auftrag, Nutzertext und Verknüpfung in derselben SQLite-Transaktion. Er lädt die ausgewählten Nachrichten chronologisch, ohne ältere Verknüpfungen zu verfolgen. Der zweite Review-Schritt erhält zusätzlich den aktuellen Entwurf. Die Historie zeigt weiterhin die originale Frage und die bestätigten Antworten. Bestehende Datenbanken erhalten die neue Tabelle beim Öffnen.

## 005 · Vorläufige Ausgabe und bestätigte Nachrichten

Der Prozessadapter liefert UTF-8-Datenblöcke an einen zeilenorientierten Parser. Dieser puffert unvollständige JSON-Zeilen. Claude-Textfragmente werden angehängt, Codex-Nachrichtenstände ersetzen den bisherigen Text. Die Vorschau wird im laufenden Auftrag gehalten. Das Harness benachrichtigt die Oberfläche höchstens etwa alle 80 ms über Teiltexte. Nach Abschluss oder Abbruch wird der Puffer verworfen. Nur die validierte Endantwort gelangt in SQLite und gegebenenfalls an den zweiten Anbieter.

## 004 · Getrennte Terminals

Der Nutzer öffnet pro Tab ein Pseudoterminal über node-pty. Der Hauptprozess entscheidet, welche lokalen Shells zur Verfügung stehen und verwaltet deren Lebensdauer. Die isolierte Brücke erlaubt typisierte Start-, Eingabe-, Größen- und Schließereignisse. xterm.js und FitAddon werden bei Bedarf geladen. Der Renderer ordnet Ausgabe und Exitcode anhand der Sitzungs-ID dem passenden Tab zu. Der Wechsel zurück zum Auftrag blendet das Terminal nur aus. Die Agenten laufen weiterhin separat über strukturierte CLI-Prozesse.

## 001 · Lokale Prozessgrenzen

React und Vite erzeugen statische Dateien. Das Electron-Hauptprogramm lädt sie lokal. Eine isolierte Preload-Brücke stellt nur fachliche Operationen bereit. Das Hauptprogramm prüft IPC-Absender und Eingaben, kontrolliert SQLite und verwaltet Kindprozesse. Es gibt keinen Netzwerkserver für die Oberfläche.

## 002 · Vertikaler Schnitt

Der erste Ablauf besteht aus Auftrag, Entwurf und optionaler Prüfung. Ein Aufruf erhält ausschließlich den Auftrag und bei der Prüfung zusätzlich den abgeschlossenen Entwurf. Die Übergabe erfolgt als Text. Ein Agent kann keine weiteren Aufrufe planen. Das feste Limit von zwei Aufrufen macht die erste Version überprüfbar.

Anbieterzugriff und Ablaufsteuerung bleiben getrennt. Codex liefert JSONL, Claude Code liefert ein strukturiertes Ergebnis. Unbekannte oder fehlerhafte Ausgaben dürfen nie als Antwort erscheinen. Neue Adapter müssen Authentifizierung, Abbruch und Ausgabeformat separat nachweisen.

## 003 · Lokale Daten

SQLite über node:sqlite vermeidet zusätzliche native Build-Schritte. Ein Lauf hat ID, Startzeit, Modus, Anbieterauswahl, Status und ggf. Fehler. Nachrichten gehören zu genau einem Lauf, sind geordnet und speichern den Autor zum Erstellungszeitpunkt. Unterbrochene Läufe werden beim nächsten Start markiert. Kein automatischer kostenpflichtiger Wiederanlauf.

Im Ausbau kommen Arbeitsbereiche, Projekte, Positionen, zeitlich begrenzte Besetzungen, Agenten, Providerprofile, Berechtigungen und adressierte Nachrichten hinzu. Positionen tragen das freigegebene Wissen. Historische Autoren bleiben unverändert. Erst mit parallelen Aufgaben wird eine persistente Zustellwarteschlange erforderlich.
