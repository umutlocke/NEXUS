# Gemeinsamer Arbeitsbereich

## Bedienung

Für den Teamchat dieselbe Fassung von Desktop und Server verwenden. Ältere Clients aus T2 kennen das neue Nachrichtenformat nicht.

Unter **Kontext → Teambereich** die Serveradresse und den eigenen Schlüssel eingeben. Im Windows- oder Mac-Dialog den Zielserver prüfen. Beide Personen brauchen dieselbe Serveradresse und jeweils einen eigenen Schlüssel.

1. **Neuer Eintrag** öffnet einen lokalen Entwurf. Dokument, Aufgabe, Wissen, Ergebnis oder Agentenprofil wählen. Aufgaben können einer Person zugewiesen und als erledigt markiert werden.
2. Unter **Ergebnisse → Vorschau ins Team übernehmen** kommen nur Titel und sichtbarer Ausschnitt in den Entwurf. Beides vor dem Teilen prüfen. Das Original bleibt privat. Der Ausschnitt kann gekürzt sein.
3. **Im Team speichern** überträgt den Entwurf an alle Mitglieder. Agentenprofile und Wissen sind reine Texte. NEXUS führt sie nicht aus. Gemeinsame Aufgaben starten keine Modellaufrufe.
4. **Abgleichen** ruft den aktuellen Stand ab. Das sichtbare Teamfenster fragt zusätzlich alle 15 Sekunden nach Änderungen. Eine neue Fassung überschreibt einen offenen Entwurf nicht. Bei Konflikten den Serverstand laden oder den eigenen Entwurf als Kopie bearbeiten und anschließend speichern.
5. Die Suche findet Titel, Inhalte, Bearbeiter und Zuständige. **Suchen und ersetzen** ändert alle wörtlichen Treffer im Entwurf. **Markdown exportieren** speichert eine lokale Kopie.
6. **Trennen** entfernt den Sitzungsschlüssel aus dem Hauptprozess. Das Schließen der Ansicht beendet den regelmäßigen Abruf. Die Verbindung bleibt bis zum Trennen, Neuladen oder Beenden verfügbar.

## Teamchat und Agentenvorlagen

Unter **Teamchat** lesen alle Teammitglieder mit. Inhaber und Mitglieder können bis zu 2.000 Zeichen pro Nachricht senden. Der Server behält die letzten 100 Nachrichten. Den Chat nach Text oder Absender filtern. **Als Aufgabe übernehmen** fügt Absender und Text in einen Aufgabentwurf ein. Erst das Speichern erstellt die gemeinsame Aufgabe. Der Chat ist von lokalen KI-Chats getrennt.

Für eine gemeinsame Vorlage unter **Einträge** einen Eintrag vom Typ **Agentenprofil** anlegen. Den Namen in den Titel schreiben und die Arbeitsweise im Inhalt beschreiben. Höchstens 48 Zeichen für den Namen und 2.000 Zeichen für die Rollenhinweise verwenden. Nach dem Speichern öffnet **Als lokales Profil prüfen** den Profilmanager. Rollenhinweise prüfen und den Anbieter, das Modell und die Position vor Ort auswählen. Das Profil wird erst beim Anlegen gespeichert. Die Vorlage überträgt keine Rechte.

Unabhängig vom Teamserver stehen beim Hinzufügen eines lokalen Profils Vorlagen für Redaktion, Codeprüfung und Projektplanung zur Wahl.

## Test auf einem Rechner

Im Repository mit Node 26 und installierten Abhängigkeiten ausführen. Für einen isolierten Funktionstest mit temporären Daten reichen die beiden Befehle.

```sh
npm run build
node tests/collab-ui.mjs
```

Der Test erstellt zwei getrennte App-Profile, einen lokalen Server und Testschlüssel. Er prüft Konflikte und die Freigabe eines gekürzten Eintrags. Er entfernt seine Testdaten nach dem Lauf.

## Eigenen Server vorbereiten

Der Server ist ein separates Node-Programm im Repository. Er läuft unabhängig vom Electron-Desktop. Für einen dauerhaften Betrieb auf einem eigenen Host einen privaten Datenordner außerhalb des Repositorys verwenden. Das folgende Beispiel setzt ein vorhandenes Elternverzeichnis voraus. Den Unterordner einmalig neu anlegen lassen. Unter Windows PowerShell gegebenenfalls `npm.cmd` verwenden.

```sh
npm ci
npm run build
node dist/core/team-server.js init ../nexus-team "Unser Team" "Umut" "Bruder"
node dist/core/team-server.js serve ../nexus-team
```

Die erste Schlüsseldatei `nexus-access-1.key` gehört dem Inhaber, die zweite dem Mitglied. Jedem ausschließlich den eigenen Schlüssel über einen vertraulichen Weg geben. Nach sicherer Aufbewahrung die Schlüsseldateien aus dem Datenordner entfernen. Der Server benötigt nur `nexus-members.json` und `team.sqlite`. Niemals Desktop-Datenbanken, Schlüsseldateien oder private Entwürfe auf GitHub ablegen.

Auf dem Serverrechner ist die Adresse `http://127.0.0.1:3971`. Dieser lokale Testzugang funktioniert auf keinem zweiten Gerät. Für zwei Rechner auf dem Host einen HTTPS-Reverse-Proxy mit eigener Domain und gültigem Zertifikat vor den Dienst setzen. Nur POST auf `/v1/team` weiterleiten. Den internen Port auf Loopback belassen. Keine Anfrageinhalte oder Authorization-Header protokollieren. Zugriffe und Anfrageraten am Proxy begrenzen. Die App akzeptiert für entfernte Ziele ausschließlich HTTPS und folgt keinen Weiterleitungen.

## Sicherungen und Schlüsselwechsel

Nach dem Build im Repository ausführen. Die Zielordner und die neue Schlüsseldatei dürfen noch nicht existieren. Erst nach dem ersten Start des Servers gibt es eine Datenbank.

```sh
node dist/core/team-maintenance.js backup ../nexus-team ../sicherung-01
node dist/core/team-maintenance.js verify ../sicherung-01
node dist/core/team-maintenance.js restore ../sicherung-01 ../team-wiederhergestellt
node dist/core/team-maintenance.js rotate ../nexus-team Umut ../neuer-zugang.key
```

Die Online-Sicherung enthält die Teamdatenbank, Namen und Rollen, aber keine Anmeldeschlüssel oder Schlüsselhashes. Sie bleibt vertraulich. Eine Prüfsumme erkennt beschädigte Datenbanken. Sie weist die Herkunft der Sicherung nicht nach. Ausschließlich selbst kontrollierte Sicherungen verwenden. Während einer Sicherung die Mitgliederdatei unverändert lassen.

Die Wiederherstellung erzeugt pro Mitglied einen neuen Schlüssel in der Reihenfolge des Manifests. Vor dem Wechsel Rollen und Mitglieder prüfen. Nur weiterhin berechtigte Personen erhalten neue Schlüssel. Erst nach einer getrennten Probe den aktiven Dienst umstellen. Den alten Datenordner bis zur Abnahme erhalten.

Ein Schlüsselwechsel schreibt zuerst eine neue Datei und ersetzt danach die Mitgliederdatei. Nach erfolgreichem Wechsel verliert der vorige Schlüssel ab der nächsten Anfrage seine Gültigkeit. Immer nur einen Administrator gleichzeitig Änderungen vornehmen lassen. Der lokale Endpunkt `GET /healthz` prüft Konfiguration und Lesbarkeit, ohne Inhalte auszugeben.

## Betrieb und Grenzen

- Ein Serverprozess für einen Arbeitsbereich. Bis zu 100 aktive Einträge mit je 12.000 Zeichen. Der gesamte aktive Textbestand wird bei jedem Abgleich gelesen. Die Versionsnummer schützt gegen Überschreiben. Ältere Fassungen werden nicht als Verlauf aufbewahrt.
- Inhaber können lesen, schreiben und löschen. Mitglieder können lesen und schreiben. Leser dürfen nur lesen. Alle sehen sämtliche Teamtexte. In der Mitgliederdatei kann der Betreiber die Rolle auf `Leser` setzen oder eine Person entfernen. Die Datei wird bei jeder Anfrage gelesen. Mindestens ein Inhaber muss bleiben. Bereits gelesene Kopien bleiben auf dem anderen Gerät verfügbar.
- Teamdaten liegen im Klartext in SQLite. Den Dienst mit einem eingeschränkten Betriebssystemkonto ausführen. Ordnerrechte, Verschlüsselung des Datenträgers, Sicherung und Wiederherstellung vor dem Betrieb prüfen. Bei gestopptem Server Datenbank und Mitgliederdatei gemeinsam sichern.
- Keine automatische Freigabe privater Daten, kein Echtzeit-Schreiben am selben Absatz und keine dauerhafte Offline-Warteschlange. Bei Verbindungsverlust Entwurf offen lassen oder als Markdown sichern. Vor erneutem Speichern abgleichen.
- Ein produktiver Cloud-Dienst, Domain, Zertifikat, externe Anmeldung und Kostenüberwachung sind nicht eingerichtet. Die Tests verwenden ausschließlich Loopback.
