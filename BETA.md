# Gemeinsame Beta von NEXUS

Ziel ist ein nachvollziehbarer Test auf zwei Rechnern. Jeder verwendet sein eigenes lokales Profil. Die Anwendung synchronisiert weder SQLite noch CLI-Konten über GitHub. Testet mit künstlichen Daten und sichert vor einem Versionswechsel bei geschlossener App den lokalen Profilordner.

## So testet ihr zu zweit

1. Beide öffnen dieselbe Version und wählen unten rechts **Beta-Test**. Die elf Bewertungen starten auf jedem Rechner offen. Entwicklungs- und Paketversion führen getrennte Listen.
2. Beginnt mit den sieben Punkten ohne Modellaufrufe. Schließt die Liste mit Escape, führt den beschriebenen Schritt aus und öffnet die Liste erneut. Die vier Online-Punkte sind freiwillig und können Kontingent verbrauchen. Eine Bewertung löst selbst keinen Auftrag aus.
3. Wählt **Bestanden** nach erfolgreicher Prüfung, **Fehler** bei einer Abweichung und **Blockiert**, falls eine Voraussetzung fehlt. Zum Zurücksetzen des einzelnen Punkts **Offen** wählen. Jede Auswahl wird lokal gespeichert. Bei einer Speicherwarnung vor dem Schließen exportieren.
4. Über **Bericht ansehen → Bericht speichern** die Markdown-Datei herunterladen. Die Vorschau enthält nur Version, Plattform, Startart und die elf Bewertungen. Die App verschickt nichts. Beide Berichte nebeneinander vergleichen und insbesondere unterschiedliche Ergebnisse auf dem anderen Rechner nachstellen.
5. Pro nachvollziehbarem Problem die [GitHub-Vorlage für Beta-Fehler](https://github.com/umutlocke/NEXUS/issues/new?template=beta.md) verwenden. Nur die betroffene Zeile und ein künstliches Beispiel eintragen. Der zweite Tester ergänzt seine Gegenprobe. Nach der Korrektur den betroffenen Punkt auf beiden Rechnern erneut bewerten.

**Bewertet** umfasst auch Fehler und blockierte Prüfungen. Eine volle Leiste ist keine Produktfreigabe. Datenverlust, ungewollte Übermittlung oder nicht stoppbare Aufträge sofort als Blocker behandeln und die betroffene Funktion bis zur Klärung nicht weiter einsetzen.

## Automatischer Durchlauf für Entwickler

Im Projektordner in einer externen PowerShell bei geschlossener App ausführen. Unter macOS für die ersten Befehle `npm` verwenden.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run test:beta
```

Der letzte Befehl baut NEXUS, prüft den Auftragsablauf mit Testadaptern und öffnet die Berichtsvorschau in einem weiteren temporären Profil. Er prüft Direktauftrag, Weitergabe des Entwurfs, Stopp eines echten lokalen Testprozesses, Fehleranzeige, neuen Auftrag und Neustart. Nach dem Stopp darf im betroffenen Auftrag nur die Benutzernachricht stehen. Der Neustart darf weder neue Aufträge erzeugen noch bestehende Nachrichten ändern.

## Versionswechsel mit einem Testprofil prüfen

Nach `npm ci` die ausführbaren Programme aus zwei vertrauenswürdigen, bereits entpackten NEXUS-Paketen angeben. Der erste Pfad muss auf Version 0.8.2 zeigen, der zweite auf die Version dieses Repository-Stands. Unter Windows beispielsweise im Projektordner ausführen und die Pfade anpassen.

```powershell
node tests/beta-upgrade.mjs "C:\Test\0.8.2\NEXUS.exe" "C:\Test\Beta\NEXUS.exe"
```

Der Test erstellt ein eigenes temporäres Profil, legt in der älteren App Beispieldaten an und startet die neue App zweimal. Er prüft die gespeicherten Inhalte und das Weiterschreiben einer Notiz. Der Test installiert keine Software. Die EXE-Dateien müssen die entpackten Programme sein. Ein Aufruf mit Installationsassistenten wäre ungeeignet.

## Separate Live-Prüfung mit Kontingent

Nur bei ausdrücklicher Freigabe des Kontoinhabers einmal `node tests/beta-run.mjs --use-quota` ausführen. Vorher beide CLIs separat anmelden. Bis zu vier Modellaufrufe je Durchlauf sind möglich. Codex rechnet eine Testaufgabe, anschließend erstellt Codex einen Entwurf, Claude prüft ihn und ein weiterer Claude-Aufruf wird während der Textausgabe gestoppt. Auch ein gestoppter Aufruf kann Kontingent verbrauchen. Keine automatischen Wiederholungen. Der simulierte Ausfall gehört ausschließlich zum lokalen Lauf.

Eine fehlende Vorschau oder eine zu schnelle vollständige Antwort gilt als offene Abbruchprüfung. Keine Anmeldedaten, Prompts, Rohantworten oder Konsolenprotokolle in Issues oder Commits übernehmen.
