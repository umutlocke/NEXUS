---
titel: "Chronik K09C"
agent: Claude 2
chat: NEXUS 2
kennung: K09C-UPGRADE
aktualisiert: 2027-01-01
tags: [nexus, agentenverlauf, claude-2, k09]
---

# Chronik · K09C

Zur [Aufgabe](Aufgaben/K09C-UPGRADE.md) und zur [Übergabe](../../uebergaben/K09C-UPGRADE.md).

## 01.01.2027 · Phase A, Wiederaufnahme nach Absturz

- Den Verlust des Ausfallvermerks mit einer Kopie der Datenbank mitten im Aufruf nachgestellt. Dabei vier weitere Fehler gefunden, vor allem: Nach einem Ausfall ließ sich der Ersatz nicht fortsetzen, wenn das Arbeitsprofil nicht mehr erreichbar war.
- Der Ersatz bleibt jetzt nach Absturz, Beenden, Pause und Notstopp für den offenen Schritt vorgesehen. Ohne neue Freigabe startet kein Aufruf.
- Am laufenden Programm geprüft, auch mit hart beendetem Prozess. Ohne die Korrektur schlägt der Test fehl.

## 01.01.2027 · Phase B, Rückwärtskompatibilität

- Mit den echten alten Programmen nachgemessen. Der frühere Befund „öffnet ohne Warnung, kein Verlust“ war zu günstig: Beta 7 zeigt nach einer neu gespeicherten Rolle keine Übersicht mehr.
- Beim Weiterarbeiten nach dem Upgrade einen weiteren Fehler gefunden: Unterbrochene Aufgaben ließen sich nicht fortsetzen. Behoben und mit 17 Ausgangsständen geprüft.
- Ein Testentwurf erreichte ungewollt dreimal das echte Codex-Programm. Ursache und Absicherung stehen in der Übergabe.
- Die Schemanummer 9 ist bei Claude 1 angefragt.

## 01.01.2027 · Phase C, Upgrade-Abnahme

- Das neue `main` mit den lokalen Zeitlimits übernommen und darauf alle 15 Pfade sowie zwei Stände mit Schema 8 geprüft, jeweils mit Weiterarbeiten nach dem Upgrade. Alle bestanden.
- Die alte Version arbeitet im neuen Test wirklich, mit simulierten Anbietern, und wird mitten im Auftrag beendet.
- Schema 9 getrennt erprobt: Ältere Stände ab M03 lehnen das Profil damit sauber ab.

## 01.01.2027 · Abnahme mit Schema 9

- Claude 1 hat Schema 9 vergeben und K09c in `main` 751d0c0 integriert.
- Die vollständige Matrix mit 19 Ausgangsständen und die Störungstests bestehen. Ab Schema 1 lehnen alle älteren Stände das neue Profil sauber ab.
