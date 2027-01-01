# Gemeinsame Beta von NEXUS

Ziel ist ein nachvollziehbarer Test auf zwei Rechnern. Jeder verwendet sein eigenes lokales Profil. Die Anwendung synchronisiert weder SQLite noch CLI-Konten über GitHub. Testet mit künstlichen Daten und sichert vor einem Versionswechsel bei geschlossener App den lokalen Profilordner.

## Beta 7 zu zweit prüfen

Jeweils einen lokalen Testordner mit einer kleinen UTF-8-Datei anlegen. Unter **Projekte** öffnen, Schreibschutz prüfen, freischalten, eine Zeile ändern, vergleichen, speichern und zurücknehmen. Nach dem Neustart muss der Ordner wieder schreibgeschützt sein. **Vergessen** darf keine Dateien löschen. [Grenzen und Agentenvorschläge](BETA7.md)

### Modellwahl und Skills weiterhin prüfen

Beide öffnen eine neue Aufgabe und aktivieren die Modellwahl. Unter **Abstimmung vor Erhöhung** muss zunächst **Ohne Abstimmung** stehen. Ohne Prüfprofil den Modellwechsel auswählen und den Hinweis auf das fehlende Profil prüfen. Danach auf **Ohne Abstimmung** zurückstellen. Das verbraucht kein Kontingent. [Test mit drei Profilen und Grenzen](BETA6.md)

1. Beide öffnen **Skills** und vergleichen Namen, Version und Text von **Codeprüfung**. Einen privaten Testentwurf nur auf Rechner A speichern. Nach Neustart muss er dort sichtbar bleiben und auf Rechner B fehlen.
2. Unter **Aufgaben → Neue Aufgabe** als Titel „Was ist 17 × 24?“ und als Akzeptanzkriterium „Richtiges Ergebnis“ eintragen. Beschreibung, Unteraufgaben, Verantwortliche und Prüfer leer lassen. **Automatische Modellwahl** einschalten, **Nur lokal** beibehalten, speichern und die Karte öffnen. Die Vorschau muss null Modellaufrufe melden. **Plan starten** muss 408 ergeben, auch nach erneutem Öffnen.
3. [Weitere Profile und Skills einrichten](BETA5.md). Für die Vorschau zwei aktive Profile mit passender Position und unterschiedlichen Leistungsstufen auswählen. Einfache und komplexe Teilaufgaben vergleichen. Vor jedem echten Start Empfänger und Kontingent prüfen. Ergebnisse getrennt festhalten und nur bereinigte Berichte austauschen.

## Download der internen Beta 0.9.0-beta.7

Die Testliste beginnt pro Version neu. Vor einem Update den vorhandenen Einzelbericht aus der Vorversion über **Bericht ansehen → Bericht speichern** sichern, falls ihr ihn noch vergleichen möchtet.

Mit GitHub anmelden und im [geprüften Lauf für 9a802fb](https://github.com/umutlocke/NEXUS/actions/runs/52145068403) unter **Artifacts** das passende ZIP herunterladen. GitHub hält diese drei Archive sieben Tage ab Erstellung vor. Danach lässt sich über [Run workflow](https://github.com/umutlocke/NEXUS/actions/workflows/packages.yml) ein neuer Lauf für den gewählten Branch starten. Dabei die Versionsnummer erneut prüfen.

| Rechner | ZIP in GitHub Actions | Paketprüfung |
|---|---|---|
| Windows x64 | `NEXUS-win-x64` | [Setup, Neustart, Profilaustausch, Dashboard und Editor bestanden](https://github.com/umutlocke/NEXUS/actions/runs/52145068403/job/161242667902) |
| Mac mit Apple Silicon | `NEXUS-mac-arm64` | [DMG, Neustart, Profilaustausch, Dashboard und Editor bestanden](https://github.com/umutlocke/NEXUS/actions/runs/52145068403/job/161242668134) |
| Mac mit Intel-Prozessor | `NEXUS-mac-x64` | [DMG, Neustart, Profilaustausch, Dashboard und Editor bestanden](https://github.com/umutlocke/NEXUS/actions/runs/52145068403/job/161249953813) |

ZIP entpacken. Unter Windows die enthaltene EXE starten. Unter macOS die DMG öffnen und NEXUS nach Programme kopieren. Die Pakete sind für interne Tests vorgesehen. Windows ist unsigniert, macOS hat eine Ad-hoc-Signatur ohne Notarisierung. Wenn das System den Start verhindert, Schutzfunktionen eingeschaltet lassen und die Blockade mit System und Version dokumentieren.

Für den Vergleich mit dem Vorgänger ist der [Lauf von Beta 6](https://github.com/umutlocke/NEXUS/actions/runs/52141978636) separat dokumentiert.

## Dashboard gemeinsam prüfen

Ab Beta 4 lässt sich die Übersicht ohne Modellaufrufe prüfen. Die folgenden Schritte ergänzen die elf Punkte der Testliste. Haltet Abweichungen separat fest.

1. Im Board eine künstliche Aufgabe mit dem Status **Blockiert** anlegen. Unter **Dashboard → Blockiert** muss sie erscheinen. Karte dort öffnen und auf **Wartet auf Benutzer** umstellen, dann speichern. Im Dashboard muss sie jetzt unter **Entscheidungen** erscheinen.
2. Unter **Systemstatus** die Zahl der aktiven Profile mit der Agentenverwaltung vergleichen. Ohne bisherige Aufgabenläufe sollten keine Messwerte erscheinen. Beträge mit dem Zusatz **teilweise** umfassen nur die verfügbaren Messungen.
3. Gibt es Chataktivität aus den letzten 24 Stunden, einen angezeigten Raum öffnen und den Titel prüfen. Unter **Zum Graph** den vollständigen Graphen öffnen. Die Vorschau im Dashboard ist auf drei Paare beschränkt. Ein leeres Profil zeigt keine Beispielverbindungen.
4. App neu starten und den Status der Testkarte erneut kontrollieren. Die Anzeige bezieht sich auf das lokale Profil. Die Zahlen auf den beiden Rechnern dürfen abweichen.

## Den Austausch ohne eigene Profildaten ausprobieren

Ladet die [Beispieldatei mit Atlas und Nova](../../tests/fixtures/beta/Beispiel-Profile.json) über **Download raw file** als JSON herunter. Beide Profile enthalten künstliche Rollenhinweise. Die Datei enthält keine Modellvorgabe.

1. Unter **Agenten verwalten → Austausch → Importieren** die Datei wählen. Die Vorschau zeigt beide Profile. Bei bereits belegten Namen schlägt NEXUS Kopien vor.
2. Nur bei Nova die Rollenhinweise übernehmen und beide Profile inaktiv importieren. Unter **Profile** prüfen, dass Atlas leere Rollenhinweise hat und Nova die Abnahmekriterien prüfen soll.
3. Beide erneut ohne Rollenhinweise exportieren. In der Vorschau dürfen weder `instructions` noch Rechte erscheinen. Auf dem zweiten Rechner die gespeicherte Datei einlesen. Beide Profile müssen dort ohne Hinweise, ohne Position und inaktiv ankommen.

Der Import legt lokale Profile an. Bei Bedarf nach der Prüfung im Teamdialog archivieren. Die Vorschau allein speichert nichts.

## Eine Position aus einer Vorlage anlegen

Unter **Agenten verwalten → Positionen & Rechte → Neue Position** eine der 17 Vorlagen auswählen, etwa **Reviewer**. Die Auswahl ersetzt den Namen und die Aufgabenbeschreibung im Entwurf und setzt alle vier Rechte auf **Vorher fragen**. Die Organisationseinheit bleibt erhalten. Namen, Beschreibung und Rechte prüfen und **Position anlegen** wählen. Bestehende Positionen ändern sich dadurch nicht.

Zum Testen **Online-Modell aufrufen** auf **Verboten** stellen. Unter **Profile** ein inaktives importiertes Profil wählen, die Position zuweisen und die angezeigten Rechte prüfen. **Profil speichern**, erneut öffnen und **Aktivieren** wählen. Bei Auswahl des Profils im Chat sollte NEXUS auf die Sperre hinweisen. Dafür ist kein Modellaufruf nötig. Die lokale Aufgabenbeschreibung wird weder an das Modell gesendet noch beim Profilaustausch mitgegeben.

## Agentenprofile zwischen zwei Rechnern austauschen

Ab Beta 3 steht unter **Agenten verwalten → Austausch** der lokale Profilaustausch zur Verfügung. Beide Personen benötigen für spätere Aufträge weiterhin ihre eigenen CLI-Anmeldungen.

1. Auf dem ersten Rechner **Exportieren** öffnen und die gewünschten aktiven oder inaktiven Profile auswählen. Die Vorschau zeigt genau den Inhalt von `NEXUS-Profile.json`. Standardmäßig enthält sie Name, Anbieter und Modellkennung. Bei Bedarf **Rollenhinweise mitgeben** wählen. Eine Änderung der Auswahl setzt die Freigabe zurück.
2. Die Klartextvorschau auf sensible Angaben prüfen, **Auswahl speichern** wählen und die Datei gezielt weitergeben. Private Dateien nicht ins Repository legen. Die Grenze liegt bei 50 Profilen und 768 KiB.
3. Am zweiten Rechner **Importieren → Profildatei wählen** öffnen. Nicht benötigte Profile abwählen. Die vorgeschlagenen lokalen Namen lassen sich ändern. Auch archivierte Profile belegen ihren Namen. Hinweise sind einzeln zu prüfen und standardmäßig abgewählt.
4. **Inaktiv importieren** legt neue Profile an. Unter **Profile** einzeln eine lokale Position zuweisen, speichern, das Profil erneut öffnen und erst nach Prüfung aktivieren. Vorhandene Profile bleiben unverändert.

Der Austausch überträgt keine Chats, Aufgaben, Wissensfreigaben, Anmeldungen, Positionen oder Berechtigungen. Eine gültige Modellkennung sagt noch nichts über die Verfügbarkeit auf dem zweiten Konto aus. Die Prüfung mit Beispieldaten gelingt ohne Online-Auftrag.

## So testet ihr zu zweit

1. Beide öffnen dieselbe Version und wählen unten rechts **Beta-Test**. Die elf Bewertungen starten auf jedem Rechner offen. Entwicklungs- und Paketversion führen getrennte Listen.
2. Beginnt mit den sieben Punkten ohne Modellaufrufe. Schließt die Liste mit Escape, führt den beschriebenen Schritt aus und öffnet die Liste erneut. Die vier Online-Punkte sind freiwillig und können Kontingent verbrauchen. Eine Bewertung löst selbst keinen Auftrag aus.
3. Wählt **Bestanden** nach erfolgreicher Prüfung, **Fehler** bei einer Abweichung und **Blockiert**, falls eine Voraussetzung fehlt. Zum Zurücksetzen des einzelnen Punkts **Offen** wählen. Jede Auswahl wird lokal gespeichert. Bei einer Speicherwarnung vor dem Schließen exportieren.
4. Über **Bericht ansehen → Bericht speichern** die Markdown-Datei herunterladen. Die Vorschau enthält nur Version, Plattform, Startart und die elf Bewertungen. Die App verschickt nichts. Über **Berichte vergleichen** die Ergebnisse nebeneinander prüfen und abweichende Ergebnisse auf dem jeweils anderen Rechner nachstellen.
5. Pro nachvollziehbarem Problem die [GitHub-Vorlage für Beta-Fehler](https://github.com/umutlocke/NEXUS/issues/new?template=beta.md) verwenden. Nur die betroffene Zeile und ein künstliches Beispiel eintragen. Der zweite Tester ergänzt seine Gegenprobe. Nach der Korrektur den betroffenen Punkt auf beiden Rechnern erneut bewerten.

**Bewertet** umfasst auch Fehler und blockierte Prüfungen. Eine volle Leiste ist keine Produktfreigabe. Datenverlust, ungewollte Übermittlung oder nicht stoppbare Aufträge sofort als Blocker behandeln und die betroffene Funktion bis zur Klärung nicht weiter einsetzen.

## Berichte in NEXUS vergleichen

Zum Ausprobieren ohne eigene Berichte gibt es [zwei Beispieldateien und die erwarteten Ergebnisse](../../tests/fixtures/beta/README.md). Diese Daten sind künstlich. Für das Beispiel beide Seiten aus den Dateien laden.

Ab Beta 2 im Dialog **Beta-Test → Berichte vergleichen** öffnen. A zeigt zunächst die lokale Liste. Über **Bericht B laden** den unveränderten Markdown-Export des zweiten Rechners auswählen. Um zwei ältere Berichte miteinander zu vergleichen, auch **Bericht A laden** verwenden. Das funktioniert bereits für zwei unveränderte Exporte aus Beta 1.

- Beide Dateien müssen dieselbe Version und Startart haben. Betriebssystem und Prozessor dürfen unterschiedlich sein. Grenze pro Datei sind 16 KiB.
- **Abweichungen** zeigt nur unterschiedliche Bewertungen. **Fehler und Blockaden** enthält auch übereinstimmende Probleme. Gemeinsam bestanden ist ein Punkt nur mit zwei positiven Bewertungen.
- Bei identischen Dateien die Herkunft prüfen. Die Berichte enthalten keine Rechner- oder Benutzerkennung. NEXUS kann daher keine zwei unabhängigen Tests bestätigen.
- **Lokale Liste** stellt A wieder auf die eigenen Bewertungen. Beim Verlassen des Vergleichs werden geladene Berichte verworfen. Die eigene Liste bleibt unverändert.

## Gegenprobe und Fehlerentwurf

**Prüfplan ansehen** zeigt beide Umgebungen und die Bewertungen für alle elf Punkte, auch wenn gerade ein Filter aktiv ist. Unter den Ergebnissen steht, auf welchem Rechner ihr welche Prüfung wiederholen solltet. Mit **Prüfplan speichern** entsteht `NEXUS-Vergleich.md`.

Für einen Fehler oder eine Blockade öffnet **Entwurf** die Vorschau zu genau einem Punkt. **Entwurf speichern** erzeugt eine Markdown-Datei. Ergänzt die Platzhalter mit den tatsächlichen Schritten und einem anonymen Beispiel. Prüft den Inhalt, bevor ihr ihn in die [GitHub-Vorlage](https://github.com/umutlocke/NEXUS/issues/new?template=beta.md) übernehmt. NEXUS sendet keine Daten an GitHub. Eine Blockade kann auch an einer fehlenden Voraussetzung liegen.

Der Vergleich liest die unveränderten Einzelberichte `NEXUS-Betatest.md`. Prüfpläne und Entwürfe sind für euch zum Lesen und Weitergeben gedacht.

## Automatischer Durchlauf für Entwickler

Im Projektordner in einer externen PowerShell bei geschlossener App ausführen. Unter macOS für die ersten Befehle `npm` verwenden.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run test:beta
```

Der letzte Befehl baut NEXUS, prüft den Auftragsablauf mit Testadaptern und öffnet die Berichtsvorschau in einem weiteren temporären Profil. Er prüft Direktauftrag, Weitergabe des Entwurfs, Stopp eines echten lokalen Testprozesses, Fehleranzeige, neuen Auftrag und Neustart. Nach dem Stopp darf im betroffenen Auftrag nur die Benutzernachricht stehen. Der Neustart darf weder neue Aufträge erzeugen noch bestehende Nachrichten ändern.

## Versionswechsel mit einem Testprofil prüfen

Nach `npm ci` die ausführbaren Programme aus zwei vertrauenswürdigen, bereits entpackten NEXUS-Paketen angeben. Der erste Pfad zeigt auf Version 0.8.2, Beta 1, Beta 2, Beta 3, Beta 4, Beta 5, Beta 6 oder Beta 7, der zweite auf die Version dieses Repository-Stands. Für die Beta-Versionen zusätzlich die Ausgangsversion als letztes Argument angeben. Unter Windows beispielsweise im Projektordner ausführen und die Pfade anpassen.

```powershell
node tests/beta-upgrade.mjs "C:\Test\Beta6\NEXUS.exe" "C:\Test\Beta7\NEXUS.exe" 0.9.0-beta.6
```

Der Test erstellt ein eigenes temporäres Profil, legt in der älteren App Beispieldaten an und startet die neue App zweimal. Er prüft die gespeicherten Inhalte und das Weiterschreiben einer Notiz, dazu Schema, Sicherung, Wiederherstellung und den Rückweg zur älteren App. Der Testordner wird danach gelöscht. Vorher `npm run build` ausführen. `node tests/upgrade-faults.mjs` mit dem Pfad zur neuen App prüft abgebrochene Umstellungen und gesperrte Datenbanken. Die Ergebnisse stehen in der [Upgrade-Matrix](../uebergaben/BETA-UPGRADE.md). Der Test installiert keine Software. Die EXE-Dateien müssen die entpackten Programme sein. Ein Aufruf mit Installationsassistenten wäre ungeeignet.

## Separate Live-Prüfung mit Kontingent

Nur bei ausdrücklicher Freigabe des Kontoinhabers einmal `node tests/beta-run.mjs --use-quota` ausführen. Vorher beide CLIs separat anmelden. Bis zu vier Modellaufrufe je Durchlauf sind möglich. Codex rechnet eine Testaufgabe, anschließend erstellt Codex einen Entwurf, Claude prüft ihn und ein weiterer Claude-Aufruf wird während der Textausgabe gestoppt. Auch ein gestoppter Aufruf kann Kontingent verbrauchen. Keine automatischen Wiederholungen. Der simulierte Ausfall gehört ausschließlich zum lokalen Lauf.

Eine fehlende Vorschau oder eine zu schnelle vollständige Antwort gilt als offene Abbruchprüfung. Keine Anmeldedaten, Prompts, Rohantworten oder Konsolenprotokolle in Issues oder Commits übernehmen.
