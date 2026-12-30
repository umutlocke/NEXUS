---
titel: "Entscheidungen"
typ: entscheidungen
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: [M04b, M05, J06]
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-3]
---

# Entscheidungen

## E1 · Testdaten in einer Transaktion anlegen

[M04b](Aufgaben/M04b.md) · [[Git-Verlauf/44c9e1e80189]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/44c9e1e80189d0bb72d8074960eb1a028dcafd3d))

**Anlass:** 300 einzelne Schreibvorgänge überschritten auf GitHub fünf Sekunden.
**Wahl:** Eine Transaktion für alle Testdaten.
**Verworfen:** Höheres Zeitlimit. Die geprüfte Löschung brauchte nur 6 ms, langsam war allein die Vorbereitung.

## E2 · Zwei Sekunden Toleranz, nur außerhalb von Windows

[M05](Aufgaben/M05.md) · [[Git-Verlauf/93371912fb36]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/93371912fb3653517443bdc56d5bb4dc9b18e2e2))

**Anlass:** `ps` nennt Startzeiten nur in ganzen Sekunden, unter Linux lag die Angabe teils mehr als eine Sekunde zurück.
**Wahl:** Dieselbe Toleranz wie bei der direkten Erkennung. Prozessgruppe und Start vor dem letzten Lebenszeichen bleiben Pflicht.
**Verworfen:** Nur auf die ganze Sekunde abrunden, wie in J07. Das fand in der Nachstellung 18 von 20 Nachkommen. Eine Toleranz auch unter Windows hätte den Schutz ohne Nutzen gelockert, denn Windows liefert Millisekunden.

## E3 · Testvorlage kopieren statt Zeitlimit erhöhen

[J06](Aufgaben/J06.md) · [[Git-Verlauf/a4b4b8093f6d]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/a4b4b8093f6d56635d2c12f6dae8eb1242eb71f2)), [[Git-Verlauf/a6beff31e402]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/a6beff31e402cc774606d50a867ae53dd182dcac))

**Anlass:** Bis zu 64 Git-Prozesse nacheinander je Test.
**Wahl:** Repositories einmal anlegen und kopieren, unabhängige Fälle trennen.
**Verworfen:** Zeitlimit für ganze Dateien. Es verdeckt langsame Tests und hätte bei extremer Überlast trotzdem nicht gereicht.

## E4 · Keine Ausnahme vom Zeitlimit

[J06](Aufgaben/J06.md) · [[Git-Verlauf/a6beff31e402]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/a6beff31e402cc774606d50a867ae53dd182dcac))

Der Auftrag erlaubte ein höheres Limit nur bei nachgewiesenem Bedarf. Auf zwei Prozessorkernen brauchte der langsamste Test 3,3 Sekunden. Deshalb gelten überall fünf Sekunden.

## E5 · `core/git.ts` nicht ändern

`syncState` startet je Aufruf vier Prozesse und wird mehrfach aufgerufen. Weniger Aufrufe würden auch die App beschleunigen. Wegen der parallelen Arbeit an M06 und J07 blieb das ein [Vorschlag](OFFENE-PUNKTE.md).

## E6 · Weitergeleitete Zustimmung reicht nicht

NEXUS 1 berichtete, der Nutzer habe die Zeitlimits an Claude 3 übertragen. Das Verbot der Zusammenführung hob das nicht auf. Claude 3 fragte nach und wartete auf die direkte Freigabe.

## E7 · Actions nicht künstlich auslösen

Der Workflow reagierte damals nur auf bestimmte Dateien. Keine davon wurde nur dafür geändert. Der fehlende Lauf wurde gemeldet.

## E8 · Push-Abläufe trennen

[J07](Aufgaben/J07.md) · [[Git-Verlauf/12d6bb756df8]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/12d6bb756df80a21d3e5ba51de22a2388a9d8e63))

Ein Test prüft nur noch einen Push-Ablauf. Das senkt die Laufzeit und verhindert, dass ein früher Fehlschlag spätere Prüfungen verdeckt. `core/git-remote.ts` blieb unverändert, weil die Datei J09 gehört.

## E9 · Einrichtung als Angebot, nicht als Sperre

[L01](Aufgaben/L01.md)

Der Assistent erscheint bei leerem Profil als Hinweis über der Startseite und öffnet sich als normale Ansicht. Ein vorgeschaltetes Fenster hätte vorhandene Wege blockiert.

## E10 · Vorlagen können nichts erlauben

[L01](Aufgaben/L01.md) · [[Git-Verlauf/878db0dd877f]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/878db0dd877f73414651243e30ef46e02b70de9a))

Das Schema der Vorlagen kennt keine Felder für Rechte, Anbieter und Modelle. Damit hängt die Grenze nicht an der Sorgfalt beim Schreiben einer Vorlage.

## E11 · Einrichtung in der Datenbank speichern

[L01](Aufgaben/L01.md) · [[Git-Verlauf/878db0dd877f]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/878db0dd877f73414651243e30ef46e02b70de9a))

Eine eigene Datei hätte die Schemanummer nicht berührt, wäre aber in Profilsicherungen verloren gegangen. Die Übernahme läuft mit in derselben Transaktion.

## E12 · Arbeitsoberfläche isoliert entwickeln

[L03](Aufgaben/L03.md) · [[Git-Verlauf/6d90171a3b7a]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/6d90171a3b7a871f3f84bc12a2d9d278a8a478a5))

Die Oberfläche liegt vollständig in neuen Dateien. Der Test baut sie in eine eigene Seite, `ui/app.tsx` bleibt unverändert. So stört L03 die laufende Integration nicht.

## E13 · Inhalte beim Verschieben nicht neu erzeugen

[L03](Aufgaben/L03.md) · [[Git-Verlauf/6d90171a3b7a]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/6d90171a3b7a871f3f84bc12a2d9d278a8a478a5))

Bereiche liegen flach nebeneinander statt verschachtelt. Entwürfe und Terminalsitzungen überstehen dadurch Teilen, Verschieben und Ansichtswechsel.

## E14 · Suche ohne eigenen Kanal

[L11](Aufgaben/L11.md) · [[Git-Verlauf/9f9c8419b6fb]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/9f9c8419b6fb5b0c795621f5da160066aa32d03c))

Die Suche nutzt dieselben Kanäle wie Ergebnisse und Projektfenster. Freigaben und Pfadprüfung gelten dadurch unverändert und müssen nicht ein zweites Mal umgesetzt werden.

## E15 · Schriftgröße beim Bauen skalieren

[L11](Aufgaben/L11.md) · [[Git-Verlauf/9f9c8419b6fb]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/9f9c8419b6fb5b0c795621f5da160066aa32d03c))

Der Build macht jede Schriftgröße vom gewählten Wert abhängig. Fremde Ansichten bleiben unverändert, künftige folgen von selbst.

## E16 · Feste Tastenkombinationen aus einer Liste

[L11](Aufgaben/L11.md) · [[Git-Verlauf/9f9c8419b6fb]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/9f9c8419b6fb5b0c795621f5da160066aa32d03c))

Bedienung, Übersicht und Konfliktprüfung lesen dieselbe Liste. Frei belegbare Tasten hätten Konflikte erst ermöglicht.
