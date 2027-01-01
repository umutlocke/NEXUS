# NEXUS

## GitHub nach Obsidian unter Windows

Nach dem ersten manuellen Export mit scripts-vault.mjs den vorhandenen Vault im Dokumente-Ordner unter NEXUS Vault öffnen. Aus dem geprüften Repository einmalig `./install-vault-sync.ps1` in PowerShell ausführen. Voraussetzung sind Node, Git und ein bestehender GitHub-Lesezugang. Die Windows-Aufgabe NEXUS-Obsidian-GitHub läuft bei Anmeldung und alle 15 Minuten unter dem eigenen Konto. In der Aufgabenplanung lässt sie sich ausführen, deaktivieren oder entfernen.

GitHub-Status.md verlinkt die Branches, Projektindex.md sammelt die Stände. Das Skript erfasst Commit-Titel und Eltern sowie die Markdown-Dokumentation des jeweils abgerufenen Branchstands. Schnell aufeinanderfolgende Commits teilen sich einen Dokumentationsstand. Lokale Notizen, externe Chats, Issues und Pull-Request-Kommentare werden nicht übertragen. Ausgelassene Zeiträume werden beim nächsten erfolgreichen Abruf anhand der dann erreichbaren Historie nachgeholt.

Letztes Prüfergebnis unter `%LOCALAPPDATA%\NEXUS-VaultSync\cache.git\status.txt`. Bei lokal geändertem GitHub-Status.md eigene Fassung umbenennen und erneut starten. Quellcode wird aus einer festen lokalen Kopie ausgeführt. Aktualisierte Skripte nach Prüfung manuell in den Installationsordner kopieren.

## Privates Chatarchiv in Obsidian

Das Archiv läuft nur auf dem eigenen Rechner und ist freiwillig. Nach dem Vault-Abgleich einmal `./install-chat-archive.ps1` ausführen. Die Windows-Aufgabe NEXUS-Obsidian-Chats läuft danach bei der Anmeldung und alle 15 Minuten. In der Aufgabenplanung lässt sie sich deaktivieren.

- **Codex:** Sitzungen, deren Titel mit NEXUS beginnt.
- **Claude Code:** Sitzungen im NEXUS-Ordner oder mit entsprechendem Titel.
- **Freebuff:** Text- oder Markdown-Exporte als `NEXUS-1.md` oder `NEXUS-2.txt` in `Dokumente/NEXUS Freebuff Import` ablegen.

Im Vault `NEXUS-Chats/Index` öffnen. Links entstehen aus Aufgabenkennungen und Commit-IDs und belegen nur eine Erwähnung. Das Ergebnis des letzten Laufs steht in `%LOCALAPPDATA%\NEXUS-VaultSync\chat-status.txt`. Eigene Ergänzungen in `Eigene Notizen` ablegen, denn eine geänderte Archivdatei wird nicht mehr aktualisiert.

Die installierte Kopie aktualisiert sich nicht selbst. Nach einem Update `chat-archive.mjs` von Hand in den Ordner `%LOCALAPPDATA%\NEXUS-VaultSync` kopieren. Zum Entfernen die Aufgabe löschen und danach Archiv, Importordner und `chat-state.json` einzeln prüfen.

## Obsidian · Lokale Projektnotizen

Mit `node scripts-vault.mjs "C:\Pfad\NEXUS Vault"` einen lokalen Stand aus HEAD anlegen. Optional als letztes Argument origin/main oder einen abgerufenen Branch angeben. Ordner in Obsidian als Vault öffnen. Start.md führt zum Projektindex mit Chronik, Aufgaben und Projektunterlagen. Ohne den automatischen Abgleich jeden Stand von Hand ergänzen, bestehende abweichende Dokumente werden nicht überschrieben. Der Vault muss außerhalb eines Git-Ordners liegen. Mehr dazu im [Projektgedächtnis](docs/entwicklung/PROJEKTGEDAECHTNIS.md). Bearbeitungen in Eigene Notizen ablegen. Keine Chatarchivierung oder Synchronisierung zwischen Geräten.

In einem neuen Direktauftrag mit Ollama oder LM Studio ein lokales Profil wählen, Obsidian anklicken und eine UTF-8-Datei mit Endung .md bis 1 MiB auswählen. Den Text auf höchstens 24.000 Zeichen kürzen, prüfen und übernehmen. Der Text ist eine Momentaufnahme. Keine automatische Auflösung von Links. Antworten können Inhalte der Notiz wiedergeben.

## Notstopp

**Notstopp** oben rechts oder Strg/Cmd+Umschalt+X beendet alle laufenden Aufträge und die dafür gestarteten Programme. Eigene Terminals laufen weiter. Neue Aufträge bleiben gesperrt, auch nach einem Neustart, bis du **Notstopp aufheben** wählst. Pausierte Aufgaben setzt du danach selbst fort.

## API-Schlüssel und Verläufe

Unter **Verbindungen → API-Schlüssel** einen beim Anbieter kopierten Schlüssel mit **Aus Zwischenablage** übernehmen. NEXUS verschlüsselt ihn mit dem Schlüsselspeicher des Systems und zeigt ihn nicht an. Jeder Schlüssel gilt nur für die API seines Anbieters.

**OpenAI API oder Anthropic API einrichten.** Beide werden getrennt vom ChatGPT- oder Claude-Abo berechnet und gelten nur für Direktaufträge. Jede API hat ihre eigene Freigabe.

1. Unter **Verbindungen** den Schlüssel übernehmen und die API aktivieren. Die Freigabe gilt bis zum Beenden von NEXUS.
2. Unter **Agenten verwalten → Positionen & Rechte** Internetzugriff und kostenpflichtige Modelle erlauben oder auf „Vorher fragen“ stellen.
3. Ein Profil mit der API und einem Modell anlegen, bei OpenAI auch mit Denkstufe, und im Direktauftrag auswählen.

**Kompatible API einrichten.** Für andere Dienste mit OpenAI-kompatibler Schnittstelle, ebenfalls nur für Direktaufträge.

1. Unter **Verbindungen → Kompatible API** Basisadresse und Modell-ID eintragen, zum Beispiel `http://127.0.0.1:8080/v1`. Externe Dienste brauchen `https`.
2. Verlangt ein externer Dienst einen Schlüssel, ihn kopieren und die Übernahme ankreuzen. NEXUS speichert ihn nicht.
3. **Ziel prüfen und freigeben** wählen und Ziel und Modell im Dialog bestätigen.
4. Ein Profil mit **Kompatible API** anlegen. Die Position braucht dieselben Rechte wie bei den anderen APIs.

Für **OpenRouter** und die experimentelle **Gemini API CLI** gibt es dort eigene Schaltflächen. OpenRouter braucht eine Modell-ID im Format Anbieter/Modell. Für Gemini muss die Datei der [Version 0.8.0](https://github.com/google-gemini/gemini-api-cli/releases/tag/v0.8.0) unter `~/.nexus/bin` liegen. Beide verlangen einen eigenen Schlüssel.

NEXUS zeigt gemeldete Token, aber keine Kosten. Ein gesetztes USD-Limit sperrt alle drei APIs deshalb.

Unter **Daten → Verläufe löschen** das Alter wählen und die angezeigte Anzahl prüfen. NEXUS löscht nichts von selbst. Gemerktes, offene Aufgaben, Wissen und Verbrauchswerte bleiben erhalten.

## Profil sichern und wiederherstellen

Unten in der Fußleiste **Daten** öffnen.

1. **Jetzt sichern** wählen und einen Speicherort außerhalb von Projekten und geteilten Ordnern angeben. NEXUS legt dort einen Ordner `NEXUS-Sicherung-…` an.
2. Mit **Sicherung prüfen** kontrollieren, ob der Ordner vollständig und unbeschädigt ist.
3. **In neuen Ordner** spielt eine Sicherung getrennt zurück. Das geöffnete Profil bleibt unverändert. Zum Öffnen der Kopie NEXUS mit dem angezeigten Startparameter `--user-data-dir="…"` aufrufen.

Enthalten sind Aufträge, Chats, Aufgaben, Wissen, Agenten, Rechte, Projektpfade, eigene Skills und der Austauschbestand. Projektdateien, Entwürfe und Anmeldungen der CLI sind nicht enthalten. Die Sicherung ist nicht verschlüsselt. Vor einem Upgrade mit neuem Datenschema sichert NEXUS automatisch in den Ordner `backups` des Profils. Startet NEXUS mit dem bisherigen Profil nicht mehr, mit `--user-data-dir` und einem leeren Ordner starten und dort die Sicherung zurückspielen.

## Modell im Profil wechseln

Öffne **Agenten verwalten**, wähle das Profil und ändere Anbieter oder Modellkennung. Prüfe den Empfänger und bestätige den Wechsel vor dem Speichern. „Modelländerung verwerfen“ behält die übrigen Eingaben. Für eine Rücknahme öffne das Profil innerhalb desselben Verwaltungsfensters erneut, wähle „Vorheriges Modell wieder einsetzen“, bestätige und speichere. Nur der letzte Wechsel in diesem Fenster ist dafür verfügbar.

Bestehende Aufgaben behalten die Profil-ID. Bei abweichendem Anbieter oder Modell sind Folgefragen zu früheren Einzelaufträgen gesperrt. Starte dafür einen neuen Auftrag. Gleichbleibende Aliase erlauben keine Aussage über einen Versionswechsel beim Anbieter.

## Modellbewertung

Öffne **Leitstand → Verbrauch & Grenzen → Letzte Aufrufe**. Unter „Bewerten“ kannst du Testausgang, Korrekturbedarf und Urteil unabhängig erfassen. „Offen“ entfernt die jeweilige Bewertung. Die jüngsten 50 Versuche des Filters sind sichtbar. **Modellbewertung** fasst alle passenden Versuche zusammen. Kennungen sind angeforderte Modelle oder Aliase. Die Auswertung ermittelt keine Rangfolge und verändert die automatische Auswahl nicht.

## Warteschlange

Direktaufträge, Chats und Aufgaben laufen über eine gemeinsame Warteschlange. Du kannst weiterarbeiten und Neues absenden, während ein Auftrag läuft. Unter **Leitstand → Warteschlange** siehst du laufende, wartende und unterbrochene Aufträge mit Grund.

- **Anhalten und fortsetzen:** Angehalten startet kein wartender Auftrag, der laufende arbeitet weiter.
- **Einstellungen:** 1 bis 4 gleichzeitige Aufträge, 1 bis 20 Modellaufrufe ohne neue Eingabe, Zeitlimit von 60 bis 3.600 Sekunden, 0 bis 3 Wiederholungen für lokale Modelle. Direktaufträge laufen untereinander immer nacheinander.
- **Nach Absturz, Neustart oder Notstopp** startet nichts von selbst. Setze jeden Auftrag einzeln fort. Gespeicherte Antworten werden nicht noch einmal angefragt.
- **Online-Aufrufe** wiederholt NEXUS nie automatisch, weil sie bereits Kontingent verbraucht haben können.

## Verbrauch und Grenzen

Öffne **Leitstand → Verbrauch & Grenzen**. Wähle das gesamte lokale Profil, ein Projekt oder „Ohne Projekt“. Der Anzeigezeitraum filtert die Summen und die letzten 50 Versuche. „Je Auftrag“ legt eine Regel für jeden einzelnen Auftrag fest. Aufgabenkarten behalten zusätzlich ihre eigenen Laufgrenzen.

1. Wähle den Bereich und gegebenenfalls den Limitzeitraum. Alle Zeitfenster laufen rückwärts ab jetzt.
2. Trage Grenzen für Aufrufe, Token oder USD ein. 0 lässt die jeweilige Größe unbegrenzt.
3. Klicke **Grenzen speichern**. Bei einer Sperre prüfe alle zutreffenden Bereiche. Eine pausierte Aufgabenkarte kann nach Anpassung fortgesetzt werden.

**Beispiel** — 20 Aufrufe im gesamten Profil über die letzten 24 Stunden und 3 je Auftrag. Entwurf und Prüfung zählen zusammen als zwei Aufrufe desselben Auftrags. Verweigerte Starts zählen nicht. Ein laufender Aufruf kann Token- und Kostengrenzen überschreiten. Bei fehlenden Werten sperrt das jeweilige aktive Limit den nächsten Start. Ein USD-Limit setzt Kostenmeldungen voraus, die derzeit nur Claude Code unterstützt. USD sind gemeldete Werte und keine Abrechnung.

Die Zählung beginnt mit K02. Sie umfasst Versuche der NEXUS-Adapter einschließlich Abbruch und Fehler. Terminalbefehle, manuelle Übergaben und lokales Rechnen ohne Modell bleiben außen vor. Die separate Kartenübersicht zeigt nur den letzten Aufgabenlauf. Projekte gelten ab der Zuordnung über die Ergebnissuche für folgende Aufgabenläufe, Fortsetzungen und Antworten auf zugeordnete Nachrichten. Dateivorschläge verwenden direkt das Dateiprojekt. Neue Einzelaufträge ohne Zuordnung zählen unter „Ohne Projekt“. Die Protokolle und Regeln gelten nur für das aktuelle Geräteprofil.

## Anbieter prüfen

Unter **Verbindungen → Funktionen** zeigt NEXUS für Codex, Claude Code, Ollama und LM Studio die Anmeldung, Modellwahl, Denkstufen und möglichen Messwerte. Nach einem Update **Verbindungen prüfen** wählen. CLI-Kennungen bleiben gespeichert. Ob das Konto ein bestimmtes Modell nutzen darf, entscheidet der Anbieter beim Auftrag. Ohne passende Denkstufe bleibt der Modellstandard aktiv.

Lokale Modelle erscheinen nach der Erkennung. Die automatische Auswahl schließt unpassende Profile aus. Eine Fortsetzung verwendet ausgewählten Kontext. Monatsbudgets sind noch in Planung.

Für einen eigenen Teamserver gibt es ein [separates Linux-x64-Paket mit Hostinger-Anleitung](deploy/team/README.md). Nach dem Build erzeugt `node deploy/team/build.mjs` das Archiv und die Prüfsumme unter `release/team`.

Unter **Kontext → Teambereich** könnt ihr Dokumente, Aufgaben und ausgewählte Ergebnisse über einen separaten Teamserver abgleichen. [Einrichtung für zwei Personen und Cloud-Vorbereitung](docs/entwicklung/TEAMBEREICH.md).

Unter **Ergebnisse** einen Treffer mit **Merken** kennzeichnen und über **Gespeichert** wiederfinden. Der Filter **Unterhaltung** grenzt Chatnachrichten auf einen Raum ein. Unter **Chats** nach Mitgliedern suchen, Räume anheften und den Lesestatus setzen. Reaktionen sind lokal.

Multi-Agent Operating Workspace

[Gemeinsame Beta und Prüfschritte](docs/beta/BETA.md)

**0.9.0-beta.7 · Interne Beta für Windows und macOS** · Für eine frische Kopie von GitHub Node.js 26 und Git installieren. Im Projektordner `npm ci` ausführen und danach `npm start`. Unter Windows bei gesperrten Skripten jeweils `npm.cmd` verwenden. Im vorbereiteten Ordner startet [NEXUS.cmd](NEXUS.cmd) die zuletzt gebaute Fassung.

[Projektübersicht](docs/README.md) · [Gemeinsame Entwicklung](docs/entwicklung/HANDOVER.md) · [Prüfprotokolle](docs/entwicklung/UMSETZUNG.md) · [Entwicklungsplan](docs/planung/ROADMAP.md) · [Änderungen](CHANGELOG.md)

![NEXUS mit Beispieldaten im Windows-Test](assets/screenshots/Vorschau.png)

## Neu in Beta 8

Im Projektfenster zeigt der Reiter **Git** Branch, Änderungen und Diff. Index, Arbeitsbaum und neue Dateien stehen getrennt; Umbenennungen nennen alten und neuen Namen, Binärdateien und gekürzte Diffs sind markiert. Einzelne Änderungen lassen sich auswählen, mit **Vormerken** in den Index übernehmen und mit Nachricht committen. Vormerken, Commit, Branches sowie Abrufen, Fast-forward und Push setzen die Sitzungsfreigabe **Bearbeiten erlauben** voraus, die Editor und Git-Schreiben im Hauptprozess umfasst; Agenten liefern weiterhin nur Vorschläge. Der Indexvergleich meldet fremd vorgemerkte Dateien und sensible Namen wie `.env`, `.env.production`, `.npmrc` oder Schlüsseldateien, auch in Unterordnern und bei Umbenennungen; beide brauchen vor dem Commit eine eigene Bestätigung. Der Namensfilter ist kein vollständiger Geheimnisschutz. Die Bestätigung ist im Hauptprozess an Projekt, Referenz, HEAD und den exakten Indexstand gebunden; fremde Teilvormerkungen bleiben erhalten, der echte Index wird nie zurückgesetzt. Der Bereich **Branches** zeigt lokale Branches, legt neue an und wechselt nur bei sauberem Stand; ungespeicherte Editorentwürfe, Änderungen und ignorierte lokale Dateien blockieren den Wechsel ohne Datenverlust, es gibt keine versteckte Ablage. Der Bereich **Remote und Abgleich** zeigt Remote-Adresse, Upstream und Abweichung vor jedem Netzwerkzugriff. **Abrufen** holt den konfigurierten Remote-Stand; **Fast-forward** übernimmt ihn nur bei sauberem Stand ohne Zusammenführung, Merge-Commit oder Ablage. Divergenz, ungesicherte Änderungen und Kollisionen mit ignorierten Dateien stoppen ohne Verlust. **Push prüfen** zeigt Ziel, Branch und ausgehende Commits; erst **Push ausführen** sendet sie ohne Zwang. Ein neuer Branch ohne Upstream wird auf den gleichnamigen Remote-Branch gepusht und mit Upstream eingerichtet. Weist der Remote ab, bleibt der lokale Commit erhalten. Legt die Git-Konfiguration des Projekts eigene Programme fest, zum Beispiel Git LFS, führt NEXUS sie nicht aus. Vormerken, Branchwechsel, Abgleich und Push dann im eigenen Terminal erledigen. [Git-Ansicht, Explorer und Grenzen](docs/beta/BETA7.md)

Die zentrale Rechteprüfung (vorgezogen aus Beta 11) ergänzt 15 Einzelrechte je Position und Projekt. Die neuen Rechte sind ohne Freigabe verboten; Agentenvorschläge benötigen **Dateien lesen** und **Dateien bearbeiten**. Abweichende Regeln je Projekt stehen im Projektfenster unter **Rechte**. [Rechte und Grenzen](docs/beta/BETA7.md)

Im Projektfenster lädt **Klonen** ein Repository aus einer freigegebenen Quelle (HTTPS, SSH oder lokaler Pfad) in einen leeren Zielordner und öffnet es schreibgeschützt als Projekt. Der Zielordner ist an die native Auswahl gebunden und wird vor dem Start erneut auf Identität und Leerstand geprüft. Zugangsdaten bleiben beim System, Submodule werden nicht geladen, laufende Klone lassen sich abbrechen. Der Checkout nutzt unabhängig von globalem `core.autocrlf` konsistente Zeilenenden nach LF, CRLF und `.gitattributes`, ohne Benutzereinstellungen zu ändern. [Klonen und Grenzen](docs/beta/BETA7.md)

## Neu in Beta 7

Unter **Projekte → Ordner öffnen** lokale Dateien lesen, oder im Projektfenster **Klonen** für ein Repository aus HTTPS-, SSH- oder lokaler Quelle in einen leeren Zielordner. Zum Bearbeiten das Projekt freischalten und vor dem Speichern die Änderungen vergleichen. [Explorer, Agentenentwürfe und Grenzen](docs/beta/BETA7.md)

## Neu in Beta 6

Unter **Aufgaben → Automatische Modellwahl** kann ein Prüfprofil über eine angefragte Erhöhung entscheiden. Ein Wechsel zu einem anderen Modell benötigt die entsprechende Auswahl. [Einrichtung, Beispiel und Grenzen](docs/beta/BETA6.md)

## Neu in Beta 5

Unter **Skills** gemeinsame Anleitungen auswählen. In **Aufgaben** die **Automatische Modellwahl** pro Karte einschalten und erlaubte Profile festlegen. **Nur lokal** ist voreingestellt. [Eigene Skills, Ollama, LM Studio und Denkstufen einrichten](docs/beta/BETA5.md).

## Freebuff manuell verwenden

1. NEXUS ab Beta 5 starten.
2. Unter **Chats** einen Raum öffnen. **Freebuff · Übergabe vorbereiten** wählen und das Ziel eintragen. Bei Bedarf Rolle, Anleitungen und einzelne Nachrichten auswählen. Die Vorschau enthält den vollständigen Text ausgewählter Nachrichten. Vertrauliches vor dem Kopieren entfernen.
3. **Auftrag kopieren** speichert die bearbeitete Vorschau im lokalen Chat und schreibt sie in die Systemzwischenablage. Beides kann sensible Daten enthalten. Bei einem Kopierfehler den gespeicherten Beitrag selbst kopieren.
4. Bei separat installierter Freebuff-CLI über **Terminal → Neues Terminal** den Projektordner prüfen, `freebuff` selbst starten, Text einfügen, absenden und die Sitzung begleiten. Die CLI hat eigene Zugriffsrechte. Ohne Installation bleibt der Auftrag lokal verfügbar.
5. Die Antwort kopieren und über **Zum Chat** zurückkehren. Direkt beim Auftrag **Antwort einfügen** wählen, mit Strg+V oder ⌘V einfügen, prüfen und **Antwort übernehmen** wählen. Über **Antworten** kann der Beitrag später bewusst als Zitat mitgesendet werden.

[Grenzen und Abnahme](docs/beta/BETA5.md) · Der lokale Oberflächentest `node tests/manual-ui.mjs` läuft nach dem Build mit einer simulierten Zwischenablage.

## Workbench

Unter **Ergebnisse** Aufträge, Aufgaben, Chats und Wissen lokal durchsuchen. Über **Ursprung öffnen** direkt zum Treffer wechseln. Eine Projektzuordnung dient als Filter. Aufgaben lassen sich als Board oder kompakte Liste anzeigen. Details stehen in der [Bedienungsanleitung](docs/entwicklung/WORKBENCH.md).

`npm run test:results` prüft die vier Sprungziele mit Testdaten. `npm run test:ram` führt zwölf Prüfungen und eine lokale Messreihe aus. `npm run test:stress` prüft große Datenmengen, Abbrüche und das Fenster mit künstlichen Daten.

## Leitstand

Über die Seitenleiste **Leitstand** öffnen. Die fünf Zahlen filtern die Karten. **Entscheidungen** zeigt alle Karten, die auf dich warten, einschließlich Rückfragen und Pausen. Ein Klick öffnet die aktuelle Karte im Board. Der Systemstatus zeigt die letzte CLI-Prüfung. Bei Bedarf oben **Verbindungen prüfen** wählen.

**Verbrauch** summiert je Karte den letzten gespeicherten Aufgabenlauf. Direkte Aufträge, Reviews außerhalb des Boards und Chats fehlen in dieser Summe. Teilweise bekannte Beträge und fehlende Messungen sind gekennzeichnet. Die Anzeige dient der Orientierung und ersetzt keine Abrechnung.

**Chats** listet bis zu vier zuletzt aktive Räume der letzten 24 Stunden. Ein Klick öffnet den gewählten Raum. Fehlgeschlagene oder unterbrochene Zustellungen zählen je Empfänger. Der **Chatgraph** verbindet die drei häufigsten Paare anhand bestätigter Zustellungen und Antworten. Er aktualisiert sich bei Änderungen und minütlich, solange der Leitstand sichtbar ist.

## Positionen und Rechte festlegen

Unter **Agenten verwalten → Positionen & Rechte → Neue Position** stehen 17 bearbeitbare Vorlagen zur Auswahl. Die vier Grundrechte beginnen mit **Vorher fragen**, die übrigen elf mit **Verbieten**. Bei der Zuordnung zu einem Profil zeigt NEXUS die lokal geltenden Rechte an.

## Agentenprofile teilen

Unter **Agenten verwalten → Austausch** ausgewählte Profile als JSON speichern oder eine Datei vor dem Import prüfen. Neue Profile sind inaktiv und haben keine Position. [Schritte für beide Rechner](docs/beta/BETA.md) · [Beispieldatei mit zwei Testprofilen](tests/fixtures/beta/Beispiel-Profile.json)

## Berichte aus zwei Betatests vergleichen

Unten rechts **Beta-Test → Berichte vergleichen** wählen. Über **Bericht B laden** den NEXUS-Export vom zweiten Rechner einlesen. Über **Prüfplan ansehen** alle elf Ergebnisse und nächste Schritte prüfen. Für ein einzelnes Problem **Entwurf** wählen. [Anleitung und Grenzen](docs/beta/BETA.md)

## Testpakete bauen und prüfen

Für 0.9.0-beta.7 den [geprüften GitHub-Lauf](https://github.com/umutlocke/NEXUS/actions/runs/52145068403) öffnen. Unter **Artifacts** je nach Rechner `NEXUS-win-x64`, `NEXUS-mac-arm64` oder `NEXUS-mac-x64` herunterladen und die ZIP-Datei entpacken.

| System                  | Befehl nach `npm ci`      | Ergebnis unter `release`             |
| ----------------------- | ------------------------- | ------------------------------------ |
| Windows x64             | `npm.cmd run package:win` | NSIS-Installer für das Benutzerkonto |
| macOS auf Apple Silicon | `npm run package:mac`     | DMG für arm64                        |
| macOS auf Intel         | `npm run package:mac`     | DMG für x64                          |

Die [GitHub-Paketprüfung](https://github.com/umutlocke/NEXUS/actions/workflows/packages.yml) erstellt die drei Varianten auf getrennten Systemen. Nach einem erfolgreichen Job liegen die Testpakete sieben Tage bei den Artefakten des jeweiligen Laufs. Über **Run workflow** lässt sich ein neuer Lauf auslösen. Binärdateien und lokale Benutzerdaten gehören nicht in die Git-Historie.

Unter Windows die EXE aus vertrauenswürdiger Quelle starten und den Zielordner wählen. Unter macOS die passende DMG öffnen und NEXUS nach Programme kopieren. Windows ist unsigniert. Die Mac-App hat nur eine lokale Ad-hoc-Signatur und keine Apple-Notarisierung. Das Betriebssystem kann den Start verweigern. Schutzfunktionen eingeschaltet lassen. Für eine öffentliche Verteilung fehlen vertrauenswürdige Signaturen und die Freigabe auf beiden Plattformen.

Die App benötigt die gewünschten Anbieter-CLIs separat. Installierte Programme verwenden die CLI-Suchpfade oder die absoluten Pfade in `NEXUS_CODEX` und `NEXUS_CLAUDE`. Unter Windows findet NEXUS Codex auch in der Codex-App aus dem Microsoft Store. Nach einem Store-Update **Verbindungen prüfen** anklicken. NEXUS fragt die aktuelle Registrierung neu ab, auch wenn der alte Store-Pfad noch existiert. Ein ausdrücklich gesetzter absoluter Pfad in `NEXUS_CODEX` hat weiterhin Vorrang. Zeigt NEXUS „CLI aktualisieren“, fehlt der gefundenen CLI eine benötigte Option. Bei „Dateisperre nicht verfügbar“ lässt sich der Dateizugriff von Codex in dieser Version nicht abschalten. NEXUS startet dann keinen Codex-Auftrag. Terminals starten in der Paketversion im Unterordner `terminal` des App-Profils. Vor Versionswechseln das lokale Profil bei geschlossener App sichern.

`npm run test:dashboard` prüft Filter, Chatgraph, Navigation und Aktualisierung ohne Modellaufruf. `npm run test:profiles` prüft den Profilaustausch mit zwei isolierten App-Profilen, die Rechtezuweisung und den Neustart. `npm run test:desktop` startet die fünf bisherigen Oberflächentests. `npm run test:beta` prüft zusätzlich den lokalen Auftragsablauf und die Berichtsvorschau ohne Modellaufrufe. `npm run test:load` verwendet temporäre Beispieldaten. Unter Windows prüft `npm run test:package` den gebauten Programmordner und einen Neustart. Auf macOS nach dem Kopieren der App `node tests/package.mjs "/Applications/NEXUS.app/Contents/MacOS/NEXUS"` ausführen.

## Wissen dauerhaft speichern

1. **Wissen → Neuer Eintrag** öffnen. Bereich, Titel und Inhalt einstellen. Quelle, Tags und eine Kurzfassung sind optional. Die Suche findet Wortanfänge in aktuellen Versionen. Eine frühere Version lässt sich als neue Fassung speichern.
2. Unter **Querverweise** Einträge verknüpfen. **Rückverweise** zeigt eingehende Links. Über eine separate Option kannst du Titel und Tags im Graphen zeigen.
3. Unter **Profilfreigaben** einzelne Profile zulassen. Ohne Freigabe bleibt der Eintrag privat. Bereich und Freigabe werden bei jedem Zugriff zusammen geprüft.
4. Im neuen Direktauftrag oder Review die Profile einstellen und **Wissen wählen** öffnen. Für ein Review brauchen beide Profile Zugriff. **Nur Kurzfassung** verwendet die hinterlegte Zusammenfassung. Die Auswahl gilt für diesen Auftrag. Ein Widerruf kann Folgefragen blockieren. Bereits gesendete Inhalte und Antworten bleiben davon unberührt.
5. Suche und Bereich bestimmen den JSON-Export von bis zu 500 aktuellen Einträgen und 5 MiB. Der Import erzeugt private Kopien ohne Profilrechte und ohne alte Versionen. Die JSON-Datei enthält Klartext.

## Den Graphen erkunden

1. Links **Graph** öffnen. Mit dem Mausrad zoomen und die Fläche verschieben. Ein Klick zeigt Details, eine Linie öffnet die zugehörigen Ereignisse in beiden Richtungen. Ein Doppelklick auf ein aktives Profil öffnet den Direktchat.
2. Knoten ziehen, um sie für diese Ansicht zu fixieren. Strg oder Umschalt beim Anklicken erweitert die Auswahl. **Fokus** beschränkt die aktuelle Ansicht auf die Auswahl und ihre Nachbarn. Über Rechtsklick und **Nachbarschaft** zu **Lokal** wechseln.
3. Über das Menü oben links zwischen den sieben Ansichten wechseln. **Global** kombiniert alle Bereiche. **Agenten** zeigt Kommunikation, **Organisation** die aktuelle Struktur und **Aufgaben** die Verantwortung und Abhängigkeiten. **Live** umfasst die letzten fünf Minuten und aktive Zustellungen.
4. Für **Wissen** im Artefaktfeld pro Zeile einen Verweis mit optionalen Tags wie `Entwurf.md #planung` eintragen. Auch Hashtags in Aufgabentiteln und Beschreibungen werden erfasst. NEXUS liest die Dateien dabei nicht.
5. Über **Filter** Agent, Projekt, Tag, Typ, Mindeststärke und Zeitraum wählen. Ein Zeitraum schließt undatierte Zuordnungen aus. Ein Typ zeigt die passenden Knoten mit ihren direkten Verbindungen. Bei großen Graphen über die Suche weitere Knoten einblenden.
6. **Zeitleiste** übernimmt die gefilterten Ereignisse. Zwischen **Ereignisse** und **Chatverlauf** wechseln. Mit dem Schieberegler springen oder die Wiedergabe starten. Der Graph folgt dem gewählten Zeitpunkt. **Replay beenden** lädt den aktuellen Stand. Laufende Aufträge arbeiten unabhängig davon weiter.
7. Das Bildsymbol speichert den Graphen als PNG. **Exportieren** in der Zeitleiste umfasst die gesamte eingefrorene Auswahl, einschließlich späterer Einträge und Nachrichtentexte. Vor dem Teilen auf private Inhalte prüfen.

## Eine Aufgabe bearbeiten

1. **Aufgaben → Neue Aufgabe** öffnen. Titel und Akzeptanzkriterien eintragen. Du kannst einen Chat verknüpfen und unter **Voraussetzungen** andere Karten wählen. Diese müssen vor dem Start abgeschlossen sein.
2. Für die manuelle Bearbeitung kannst du die Karte direkt bearbeiten. Zum Abschluss das Ergebnis eintragen, **Abgeschlossen** wählen und die Kriterien bestätigen.
3. Für einen Agentenlauf bis zu acht Unteraufgaben eintragen, eine pro Zeile. Ohne Einträge gilt der Titel. Ein festes Profil oder die automatische Zuweisung wählen. Ein zusätzliches Prüfprofil erhält alle Beiträge und fasst sie zusammen.
4. **Grenzen pro Lauf** prüfen. Aufrufe und Sekunden sind begrenzt. Token und USD werden erst nach einer Antwort gemessen. Ein einzelner Aufruf kann die Grenze überschreiten. USD setzt durchgehend Claude voraus.
5. Speichern und die Karte erneut öffnen. Die Besetzung prüfen und **Plan starten** wählen. Nur Titel, Beschreibung, Kriterien, Rollenhinweise und der jeweilige Schritt gehen an die bearbeitenden Profile. Chatverläufe und Artefakte bleiben lokal.
6. **Pausieren** unterbricht den laufenden Aufruf. **Fortsetzen** überspringt gespeicherte Antworten. Die offene Anfrage kann erneut Kontingent verbrauchen. Bei ausgeschöpften Grenzen zunächst das Budget prüfen und gegebenenfalls anpassen. Änderungen am Auftrag können den Checkpoint verwerfen.
7. Ergebnis prüfen, Entscheidung begründen und **Freigeben**, **Überarbeiten** oder **Ablehnen** wählen. Bei Rückfragen die Antwort für den nächsten Lauf in die Beschreibung übernehmen.

GitHub enthält den Quellcode, Tests und die Dokumentation. Jede Installation hat eigene Aufgaben, Profile und Chats. Die lokale Datenbank gehört nicht ins Repository.

## Chats und Übergaben

**Automatische Übergabe** · Im Gruppenchat zwei bis acht Profile in der gewünschten Reihenfolge erwähnen, etwa `@Atlas @Beta Entwerft und prüft einen Testplan.` Die Option aktivieren, Reihenfolge und Grenzen prüfen und **Übergabe starten** wählen. Ohne Erwähnungen gilt die Reihenfolge der Raumliste. Nur die jeweils letzte Antwort wird automatisch weitergereicht.

**Gezielte Chats** · Oben auf einen Profilnamen klicken oder `@Atlas` schreiben. Für Leerzeichen `@{Team A}` verwenden. Mehrere Erwähnungen sind möglich. Ohne Erwähnung geht die Nachricht an alle Profile. **Thread** zeigt zusammengehörige Antworten. **An … weitergeben** bereitet ein Zitat vor, das du vor dem Senden prüfen kannst.

Unter **Chats → Neuer Chat** ein aktives Profil für einen Direktchat oder mehrere für eine Gruppe auswählen. **Antworten** sendet die gewählte Nachricht vollständig als Zitat mit. Pro Empfänger kann Kontingent anfallen.

Weitere Informationen stehen im [Zielbild](docs/planung/PROJECT_SPEC.md), in der [Architektur](docs/entwicklung/ARCHITECTURE.md) und unter [Sicherheitsgrenzen](SECURITY.md).

## So öffnest du NEXUS unter Windows

1. Öffne den Ordner **NEXUS** im Explorer. Dort liegen diese Anleitung und **NEXUS.cmd**.
2. Doppelklicke auf **NEXUS.cmd**. Wenn Windows Dateiendungen ausblendet, erkennst du den Starter am Typ „Windows-Befehlsdatei“.
3. Warte, bis die Verbindungen geprüft sind. Wähle **Direkt** für einen Anbieter oder **Review** für Entwurf und Prüfung. Die Eingabe unten ist für deine Aufträge.

Für den vorbereiteten Ordner sind keine Installationsbefehle nötig. Bei einer frischen Kopie von GitHub zuerst die folgenden Installationsschritte ausführen. Die App benötigt zur Laufzeit kein GitHub-Konto.

Während einer Antwort erscheint je nach Anbieter eine Live-Vorschau. Der Verlauf enthält nur abgeschlossene Nachrichten. Mit **Auftrag stoppen** kannst du den laufenden KI-Auftrag abbrechen. Eigene Terminal-Tabs laufen dabei weiter.

## Arbeitsoberfläche und Einstellungen

**Arbeitsoberfläche** in der Seitenleiste zeigt Mitarbeiter, Chats, Projekte und weitere Ansichten als Tabs nebeneinander. Damit mehrere Aufträge zugleich laufen, unter **Einstellungen** die Grenze **Gleichzeitige Aufträge** erhöhen. Voreingestellt ist einer.

Strg+K sucht und öffnet, Strg+Komma öffnet die Einstellungen, F1 zeigt Hilfe und alle Tastenkombinationen.

## Einrichtung mit Assistent

Bei leerem Profil bietet NEXUS die Einrichtung auf der Startseite an, sonst über **Einrichtung** in der Seitenleiste. Acht Schritte führen durch Vorlage, Organisation, Projektordner, Anbieter, Mitarbeiter und Rechte. Jeder Schritt lässt sich überspringen und später fortsetzen. Erst die Bestätigung der Zusammenfassung legt etwas an, vorhandene Einträge bleiben unverändert.

Zur Wahl stehen Leerer Arbeitsbereich, Softwareunternehmen, Startup, Forschung, Persönliche Assistenz, Projektmanagement und eigene Vorlagen. Die APIs gehören nicht zur Einrichtung, siehe **API-Schlüssel und Verläufe**. Ohne Assistent geht es so:

## Den ersten Agenten einrichten

1. Links **Agenten verwalten** öffnen. Optional unter **Organisation** eine Abteilung anlegen und weitere Einheiten unterordnen. Unter **Positionen & Rechte** eine Funktion wie „Entwicklung“ anlegen und bei Bedarf einer Einheit zuordnen.
2. Unter **Profile** einen Namen eingeben, etwa „Atlas“. Position und Anbieter wählen. Die Modellkennung für den CLI-Standard leer lassen oder eine vom eigenen Konto unterstützte Kennung eintragen. Optional kurze Rollenhinweise ergänzen und **Profil anlegen** anklicken.
3. Das Fenster schließen und im Anbieterfeld des neuen Auftrags das Profil auswählen. **Standard** verwendet den Anbieter ohne zusätzliches Profil. Beim Review sind die beiden Profile getrennt auswählbar.
4. Zum Umbesetzen ein vorhandenes Profil öffnen und die Position wechseln oder **Ohne Position** wählen. Änderungen speichern. Einer Position können mehrere Profile zugeordnet sein. Nur aktive, zugeordnete Profile sind für neue Aufträge auswählbar.

### Rechte und Lebenszyklus

Unter **Positionen & Rechte** legst du für Online-Aufrufe, Review-Teilnahme und das Weitergeben früherer Nachrichten jeweils **Vorher fragen**, **Erlauben** oder **Verbieten** fest. Standardmäßig fragt NEXUS. Weitere elf Rechte (Dateien lesen, anlegen, bearbeiten und löschen, Terminal, Programme starten, Git, Abhängigkeiten installieren, Aufgaben delegieren, Wissen bearbeiten und kostenpflichtige Modelle) sind ohne Freigabe verboten. **Aufgaben delegieren** brauchen alle Profile einer automatischen Übergabe außer dem letzten sowie Arbeitsprofile mit geplantem Modellwechsel. Einträge mit dem Zusatz „noch ohne Funktion“ bewirken derzeit nichts, da Agenten diese Fähigkeit nicht haben. Bei einem Review prüft NEXUS beide gewählten Profile vor dem ersten Aufruf. Ein Verbot stoppt den ganzen Auftrag. Im Projektfenster unter **Rechte** kannst du je Rolle und Projekt eine abweichende Regel wählen. Sie gilt nur für Dateivorschläge. Die Auswahl **Standard** führt einen Auftrag ohne Positionsprofil aus. NEXUS fragt dann vor jedem Start nach.

**Duplizieren** kopiert die gespeicherten Profileinstellungen unter neuem Namen. Die Kopie ist inaktiv. **Deaktivieren** pausiert die Verwendung eines Profils. **Archivieren** verschiebt es ins Archiv. Nach **Wiederherstellen** findest du es unter **Profile** und kannst es dort aktivieren. Vor Änderungen einen laufenden Auftrag abschließen oder stoppen.

Beim Anbieterwechsel wird das Modellfeld geleert. Vorschläge sind keine Bestätigung der Verfügbarkeit. Bei einem Fehler die Kennung und den Zugang über die jeweilige CLI prüfen.

## Ein Gespräch fortsetzen

1. Im Verlauf einen abgeschlossenen Auftrag öffnen und **Gespräch fortsetzen** wählen.
2. Die Nachrichten anhaken, die für die Folgefrage nötig sind. Die Auswahl ist zunächst leer. Bis zu 48.000 Zeichen können übernommen werden.
3. Die neue Frage eingeben. Im Direktmodus gehen Frage und Auswahl an den bisherigen Anbieter, beim Review an beide Anbieter. Es gelten die aktuell angemeldeten CLI-Konten.
4. **Folgefrage senden** wählen. Im Verlauf entsteht ein neuer Eintrag. Über **Ursprung öffnen** gelangst du zurück. So lassen sich mehrere Varianten ausprobieren, ohne eine frühere Antwort zu überschreiben.

Nur die ausgewählten Nachrichten aus diesem einen Auftrag werden mitgeschickt. Frühere Profilnamen, Modellkennungen und Rollenhinweise bleiben bei Folgefragen erhalten. Die aktuellen Berechtigungen gelten weiterhin. Bei einem Wechsel von Position oder Anbieter einen neuen Auftrag starten. Ältere Aufträge und andere Gesprächszweige bleiben lokal.

## Das Terminal in der App verwenden

Unten **Terminal** wählen, zum Beispiel **Windows PowerShell** auswählen und auf **Neues Terminal** klicken. Unter **Projektordner** wählst du einen freigegebenen Ordner als Startordner. Ohne Auswahl gilt: Im Entwicklungsbetrieb startet die Shell im Projektordner, in der installierten App im Ordner `terminal` des Benutzerprofils. Gib `pwd` ein und drücke die Eingabetaste, um den Pfad zu sehen. Die Symbole daneben teilen die Ansicht, ändern die Schriftgröße und durchsuchen den Verlauf. Ein Doppelklick auf einen Tab benennt ihn um. Mit **Einklappen** schließt du den Bereich, die Tabs laufen weiter. Das × am Tab beendet die Sitzung.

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

Der Desktop startet auch ohne angemeldete Anbieter. Für Online-Aufträge zuerst die gewünschte CLI separat anmelden. Details und Testschritte stehen im Umsetzungsprotokoll. Beide macOS-Pakettests sind bestanden. Die Prüfung mit echten Anbietern steht dort noch aus. Unter Windows bestanden Direktauftrag, Review, Stopp im Stream und Neustart mit echten Anbietern auf dem Entwicklungsstand von Beta A.
