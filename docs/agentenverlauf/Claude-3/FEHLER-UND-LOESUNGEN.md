---
titel: "Fehler und Lösungen"
typ: fehler
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: [M04b, M05, J06]
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-3]
---

# Fehler und Lösungen

## Gefundene Fehler

| Nr. | Symptom | Ursache | Lösung | Commit |
|---|---|---|---|---|
| F1 | Löschtest überschreitet unter Windows fünf Sekunden | 300 Testeinträge mit je eigenem Schreibvorgang | Eine Transaktion, siehe [M04b](Aufgaben/M04b.md) | [[Git-Verlauf/44c9e1e80189]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/44c9e1e80189d0bb72d8074960eb1a028dcafd3d)) |
| F2 | Nach einem Absturz fehlt auf macOS ein übrig gebliebener Prozess | **Fehler in der App:** Startzeit in ganzen Sekunden mit Millisekunden verglichen | Toleranz außerhalb von Windows, siehe [M05](Aufgaben/M05.md) | [[Git-Verlauf/93371912fb36]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/93371912fb3653517443bdc56d5bb4dc9b18e2e2)) |
| F3 | Drei Abgleichtests überschreiten das Zeitlimit | 29 bis 64 Git-Prozesse je Test | Kopierte Vorlage, siehe [J06](Aufgaben/J06.md) | [[Git-Verlauf/a4b4b8093f6d]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/a4b4b8093f6d56635d2c12f6dae8eb1242eb71f2)) |
| F4 | `EPERM` beim Aufräumen | Folge von F3: Nach dem Abbruch lief noch Git im Testordner | Entfällt mit F3 | [[Git-Verlauf/a4b4b8093f6d]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/a4b4b8093f6d56635d2c12f6dae8eb1242eb71f2)) |
| F5 | `emergency-ui` bleibt hängen | Der Test wartete auf einen echten Klick in der Rückfrage | Der Test antwortet selbst und prüft, dass die Rückfrage erscheint | [[Git-Verlauf/a6beff31e402]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/a6beff31e402cc774606d50a867ae53dd182dcac)) |

F6 · Der Test zur Push-Bestätigung prüfte Branch und HEAD nicht wirklich, weil die Bestätigung schon vorher verfiel. Die Schutzprüfung selbst war vorhanden. Getrennte Tests in [[Git-Verlauf/12d6bb756df8]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/12d6bb756df80a21d3e5ba51de22a2388a9d8e63)), siehe [J07](Aufgaben/J07.md).

F7 · Der neue Oberflächentest schien zu hängen. Ein unsichtbares Testfenster zeichnet nur einmal pro Sekunde, jeder Klick dauert dadurch rund zwei Sekunden. Das betrifft alle Oberflächentests, nicht die App. Siehe [L01](Aufgaben/L01.md).

F8 · `letters-ui` meldet zeitweise einen Sprung der Leseposition um rund 148 Pixel. Unter Last scheiterten 5 von 11 Läufen mit L01 und 6 von 10 auf [[Git-Verlauf/1b2f06a08466]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/1b2f06a08466865d04d24885e10e315c9e15215f)). Ursache nicht untersucht, nicht Teil von L01.

F9 · In geteilten Bereichen blieb für Chatnachrichten kaum Höhe, und „daneben öffnen“ ließ die Ansicht auf einen Bereich zurückfallen. Beides fiel im ersten Oberflächentest und auf Bildschirmfotos auf und ist in [[Git-Verlauf/6d90171a3b7a]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/6d90171a3b7a871f3f84bc12a2d9d278a8a478a5)) behoben, siehe [L03](Aufgaben/L03.md).

F10 · Bei zwei gleichzeitigen Aufträgen stand ein arbeitender Mitarbeiter auf „Bereit“. Aufgefallen auf einem Bildschirmfoto, behoben in [[Git-Verlauf/050ab041c39b]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/050ab041c39b23a39c8bdda140cfc99f89b6fff8)). Außerdem endete der Rundgang von `hostile-ui` zu früh, weil die Seitenleiste eingeklappt war. Er wurde erweitert, nicht gelockert.

F11 · Bei 140 % Schrift wurde die Seitenleiste abgeschnitten, die Kopfzeile ragte zeitweise über das Fenster hinaus. Auf Bildschirmfotos und durch die Breitenprüfung aufgefallen, behoben in [[Git-Verlauf/9f9c8419b6fb]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/9f9c8419b6fb5b0c795621f5da160066aa32d03c)).

F12 · Nach der Übernahme von K04 hätte die Arbeitsoberfläche Direktchats mit Anthropic-Profilen angeboten, die der Hauptprozess ablehnt. Die Prüfung nannte nur OpenAI. Sie nutzt jetzt `paidApi`, ein Test deckt alle Anbieter ab.

F13 · Ein Lauf von `npm test` meldete 478 von 494 bestandenen Tests ohne sichtbaren Fehlschlag. Seine Ausgabe war gefiltert, die Ursache ist deshalb nicht belegt. Zehn weitere Läufe auf demselben Stand bestanden vollständig.

## Fehlgeschlagene Wege

- **Testfenster beschleunigen (F7).** Vier Startoptionen gegen die Drosselung, `setBackgroundThrottling` und eine simulierte Aktivierung änderten nichts. Der Test läuft ungekürzt und dauert knapp drei Minuten.
- **Zeitüberschreitung lokal nachstellen (F1).** Auch unter Plattenlast brauchte der alte Test höchstens 2,4 Sekunden. Der Nachweis kam erst durch Lauf 20.
- **Künstliche Prozessorlast als Vergleich (F3).** Die Last wirkte fast nur im ersten Durchgang. Aussagekräftig wurde erst die Begrenzung auf feste Prozessorkerne.
- **Hilfsfunktion `cloneOf` entfernen.** Die Tests aus J07 benutzen sie. Vor der Veröffentlichung mit unveränderter Signatur wiederhergestellt.

## Eigene Irrtümer

- **Lastvergleich „2 von 18 gegen 0 von 30 Abbrüche“.** Er benachteiligte den alten Stand, weil dieser zuerst lief. Mit [[Git-Verlauf/a6beff31e402]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/a6beff31e402cc774606d50a867ae53dd182dcac)) durch neue Messungen ersetzt.
- **„Vor der Übernahme von `main` bestand `emergency-ui` noch.“** Der Test hing in der Wiederholung auch auf [[Git-Verlauf/7aa9c9682b94]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/7aa9c9682b94640fcfb0e1b61dcb3218119ecec2)). Frühere Erfolge beruhten vermutlich auf einer Bestätigung von Hand, belegt ist das nicht.

## Sicherheitsrelevante Erkenntnisse

- **Löschung wirkt.** Nach dem Löschen steht keines der vier Suchwörter mehr in der Datenbankdatei. Ohne `VACUUM` oder `secure_delete` schlägt der Test fehl.
- **Gesperrte Datenbank.** Das Löschen bricht nach gut einer Sekunde ab, ändert nichts und gelingt beim zweiten Versuch vollständig.
- **Fremde Prozesse bleiben geschützt.** In 90 nachgestellten Abstürzen unter Linux wurde unter 10.716 Einträgen kein fremder Prozess und kein Terminal erkannt.
- **Voraussetzung dafür:** Jeder Aufruf von `processes.spawn` setzt außerhalb von Windows `detached`. Neue Aufrufe müssen das beibehalten.
- **Lockerung in J07.** Die dortige Fassung hätte die Grenze auch unter Windows gelockert. Die Integration behielt die Fassung von `main`.
