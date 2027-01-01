---
titel: "Chronik BETA-UPGRADE"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
kennung: BETA-UPGRADE
status: teilweise
aktualisiert: 2027-01-01
tags: [nexus, agentenverlauf, claude-2, beta-upgrade]
---

# Chronik BETA-UPGRADE

Eigene Datei, weil die übrigen Dateien dieses Ordners bis zur Integration nur auf anderen Branches liegen.

## 01.01.2027 · Ausgangsmessung

- Neuer Branch vom aktuellen `main`.
- Installer gibt es nur für Beta 6 und Beta 7. Sie wurden entpackt, nicht ausgeführt. Die älteren Programme entstanden aus ihren Commits.
- Der vorhandene Upgrade-Test scheiterte am aktuellen Stand. Ursache waren überholte Erwartungen, kein Datenverlust.

## 01.01.2027 · Matrix, Abbrüche und Sperren

- Der Test vergleicht jetzt jede Zeile. Eine Gegenprobe mit zehn künstlichen Verlusten wurde vollständig erkannt.
- 15 Ausgangsversionen und der gleiche Stand als Gegenprobe bestehen.
- Der Prozess wurde vor jedem der 49 Schritte beendet, das gebaute Programm an neun Zeitpunkten. Es gab keinen halben Zustand.
- Gefunden: Eine kurze exklusive Sperre verhindert den Start, weil die Sicherung nicht wartet. Die Korrektur betrifft eine gemeinsame Datei und ist bei Claude 1 angefragt.
- Ein Testlauf hing am eigenen Hilfsprogramm. Behoben.

## 01.01.2027 · Übergabe

- Matrix mit bestandenen, fehlgeschlagenen und nicht durchführbaren Prüfungen geschrieben.

## 01.01.2027 · U2 und U3

- Der Start versucht es bei einer Sperre höchstens dreimal. Danach bricht er ab, das Profil bleibt unverändert.
- Beim Nachmessen zeigte sich mehr als erwartet: NEXUS öffnete und beschrieb eine fremde Datenbank mit passender Schemanummer und ein beschädigtes Profil im aktuellen Schema. Beides wird jetzt vor dem Öffnen erkannt.
- Eine frühere automatische Sicherung konnte unter Windows halb gelöscht zurückbleiben. Sie wird jetzt nur noch als Ganzes ersetzt.
- Meldungen nennen den Grund auf Deutsch. Geprüft am Fenster des gebauten Programms.

## 01.01.2027 · Matrix wiederholt

- In der ersten Wiederholung schlugen zwei Läufe fehl. Ursache war ein Vergleich im Test mit einem veralteten Stand, kein Datenverlust. Der Test vergleicht jetzt genauer.
- Nach der Übernahme von `main` liefen alle Pfade und Störungstests erneut.

## 01.01.2027 · Versionsvergabe und J11

- Empfehlung: 0.9.0-beta.8 als nächste Nummer, danach zu jeder Schemanummer eine eigene Version. Mit einem Testpaket erprobt, die zentrale Nummer ist unverändert.
- Vorschlag für die Aufnahme von `exchange-state.json` in die Profilsicherung an Freebuff 2 übergeben.
- Der Nutzer hat 0.9.0-beta.8 bestätigt. Claude 1 setzt die Nummer bei der Integration.
- Hinweis von Claude 1 nachgemessen: Ältere Stände können Karten mit Ausfallprofil (K09) nicht lesen, Beta 7 startet damit nicht. Die Karten bleiben unverändert. Die Versionsregel gilt deshalb auch für neue Felder in gespeicherten Daten.
