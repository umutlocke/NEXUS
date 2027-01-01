# Architekturentscheidungen

## Öffnen des Profils

`core/main.ts` öffnet das Profil nur über `openProfile` in `core/profile.ts`. Dort liegen Prüfung, begrenzte Wiederholung und Sicherung vor einer Umstellung. `core/sqlite.ts` übersetzt Fehler und erkennt NEXUS-Datenbanken an einem Mindestbestand von Spalten.

`core/checkpoint.ts` entscheidet, ob gespeicherte Teilergebnisse noch zum aktuellen Plan gehören. `tests/stored-format.test.ts` hält das gespeicherte Format je Schemanummer fest und scheitert, wenn sich nur eines von beiden ändert.

## Darstellung von Nachrichten

`ui/markdown.ts` liest Markdown und liefert reine Daten, nie HTML. `ui/message.tsx` stellt sie mit `MessageText` dar und kopiert mit `CopyButton`. Neue Ansichten nutzen `MessageText`, statt Modelltext selbst aufzubereiten.

## Lokale Modelle

`shared/local-models.ts` prüft Kennungen für Oberfläche und Kern mit derselben Regel. `core/local-timeouts.ts` überwacht Verbindung, ersten Text, Pausen und Gesamtdauer eines Aufrufs und meldet Überschreitungen als `LocalTimeoutError`. Nur Antworttext gilt als Fortschritt. Denktext zählt nicht, ein Modell muss also innerhalb der Grenze für den ersten Text mit der Antwort beginnen.

## K08 und K09 · Modellwahl und Ausfallprofil

`demand` in `shared/router.ts` schätzt den Anspruch eines Schritts, `plan` in `shared/plan.ts` wählt daraus Profil, Alternative und Ersatz. Die Alternative dient der fachlichen Hochstufung, der Ersatz nur dem Ausfall. Beide dürfen nie dasselbe Profil sein.

Der Grund eines Ausfalls steht als `outage` im Checkpoint der Karte, bis der offene Schritt erledigt ist. Zeitlimits lokaler Modelle erkennt `core/runner.ts` am Fehlernamen `LocalTimeoutError`.

## K06 und K07 · Gemini und Prüferwahl

`core/gemini.ts` startet die geprüfte Gemini API CLI. Die Verbindung belegt denselben Platz wie eine kompatible API in `core/compatible.ts`, es ist also höchstens eine davon aktiv. Zu jeder neuen CLI-Version gehören neue Prüfsummen und eine erneute Prüfung des Antwortformats.

`reviewer(author, cast)` in `shared/api.ts` bestimmt die Prüfseite aus den gespeicherten Profilen. `other()` liefert nur noch die Vorgabe für ältere Aufträge ohne zweites Profil und darf nicht mehr direkt als Empfänger dienen.

## K05 · Kompatible APIs

`core/compatible.ts` prüft das Ziel und sendet an Chat Completions. Die freigegebene Verbindung liegt nur in `Providers.compatible`, immer höchstens eine. Als Modell speichert ein Profil `compat:` und einen Hash aus Basisadresse und Modell. Damit braucht K05 weder ein neues Schema noch einen eigenen Speicherort.

## L03 und L11 · Arbeitsoberfläche

`ui/desk.tsx` bettet vorhandene Ansichten in Tabs ein und baut sie nicht nach. `ui/desk-layout.ts` hält die Anordnung als flache Liste von Rechtecken, dadurch bleiben Entwürfe beim Verschieben erhalten. Es gibt ein Terminal für die ganze App, das zwischen den Ansichten umgehängt wird.

Neue Tastenkürzel gehören in `ui/shortcuts.ts`, neue Einstellungen in `ui/settings.tsx`. `vite.config.mjs` macht Schriftgrößen in Pixeln beim Bauen skalierbar. Die Datei lädt auch Vitest, dort keine Testeinstellungen eintragen.

Welche Anbieter in Tabs chatten dürfen, entscheidet `paidApi` in `shared/models.ts`. Neue abgerechnete Anbieter dort eintragen.

## J10 · Projektmanifest

`shared/manifest.ts` enthält Format und Prüfung, `core/manifest.ts` Vorschau, Export und Import, `ui/manifest.tsx` den Reiter. Die gemeinsame Kennung steht in `projects.manifest` und ist je Profil eindeutig. Die lokale `projects.id` bleibt davon getrennt, daran hängen weiterhin Rechte, Aufgaben und Verlauf.

Jede Vorschau liefert eine einmalige Referenz. Hat sich Datei oder Projekt seitdem geändert, verfällt sie. J11 erweitert dieses Format und braucht dafür eine neue Version.

## K04 · Anthropic API

`core/anthropic.ts` ist ein eigener Adapter neben der Claude-Code-CLI, `Providers.invoke` wählt ihn aus. `paidApi` in `shared/models.ts` fasst alle getrennt berechneten Anbieter zusammen und ist die einzige Stelle, die K05 für die Sperren erweitern muss.

Der Adapter nimmt nur Textblöcke an. Neuere Claude-Modelle senden zusätzlich Denkblöcke. Vor ihrer Aufnahme in `shared/anthropic.ts` muss er diese überspringen.

## J09 · Worktrees

`core/worktrees.ts` verwaltet Besitz, Aufgabe, Branch, Pfad und Zustand in der Tabelle `worktrees` (Schema 7). `core/worktree-git.ts` führt die zugehörigen Git-Befehle aus. Beide teilen sich die Sperre je Projekt mit `core/git.ts`, damit Commit, Branchwechsel und Übernahme nicht gleichzeitig laufen.

Worktrees sind keine Projekte und erscheinen nicht in der Projektliste. Die Konfliktprüfung läuft nur im Objektspeicher. Konflikte löst J09 nicht, das gehört zu J08. Aufträge der Warteschlange arbeiten noch nicht in Worktrees. Dafür ist je Worktree ein eigenes `lane` vorgesehen.

## M07 und L01 · Warteschlange und Einrichtung

`core/queue.ts` verwaltet Reihenfolge, Zeitlimit und Zustand aller Aufträge. `core/usage.ts` prüft Grenzen und Wiederholungen vor jedem Aufruf. Direktauftrag, Chat und Board reichen ihre Arbeit nur noch ein. Direkt vor dem Start prüft jeder Auftrag Rechte, Profile und Verbindung erneut. Die Tabelle `jobs` enthält weder Anfragen noch Antworten.

Neue Modellaufrufe gehören in einen Eintrag der Warteschlange und laufen über `usage.track`. Automatisch ausgelöste Aufträge brauchen `parent`, sonst greifen Schleifenerkennung und Rundenlimit nicht. Aufträge mit nicht gespeichertem Inhalt brauchen `secret: true`.

`core/onboarding.ts` hält den Entwurf der Einrichtung in der Datenbank und übernimmt ihn in einer Transaktion. Ordnerpfade kommen nur aus dem nativen Auswahldialog. Vorlagen kennen weder Rechte noch Anbieter noch Modelle.

**Schema 6** fasst beide Erweiterungen zusammen. Auf den Branches hatten M07 und L01 jeweils die Nummer 5 mit unterschiedlichen Tabellen. Die 5 wird deshalb nicht verwendet, damit auch Testprofile dieser Branches vor der Aktualisierung gesichert werden.

## K03 · API neben CLI-Anbietern

`openai` ist ein eigener Anbieter hinter `Providers.invoke`. `core/openai.ts` enthält Anfrage und Streaming, `core/main.ts` die Freigabe je Sitzung. Verbrauch und Grenzen laufen wie bei allen Anbietern über `usage.track`. Die API ersetzt keine CLI-Anmeldung, und NEXUS wechselt nie von selbst zwischen Abo und API.

Die Modelle stehen fest in `shared/models.ts`. Eine Abfrage des Kontos entfällt, weil sie den Schlüssel ohne Auftrag verwenden würde. `paidModels` prüft bisher nur der Direktauftrag. Deshalb erhalten Chat, Board und Dateivorschläge in `core/main.ts` einen Aufruf, der die API ablehnt. Wer das ändert, muss vorher das Kostenrecht in diesen Wegen prüfen.

## M05 · Prozesse und Notstopp

core/processes.ts startet alle Programme, die NEXUS selbst verantwortet. Die Tabelle `processes` speichert ID, Name und Startzeit sowie alle drei Sekunden ein Lebenszeichen. `emergency` speichert die Sperre. Der Notstopp sperrt zuerst, beendet dann und speichert zuletzt. Ein Speicherfehler hält den Stopp nicht auf.

Nach einem Neustart vergleicht NEXUS ID, Name und Startzeit mit der Systemauskunft. Ein Nachkomme gilt nur als eigener Prozess, wenn er vor dem letzten Lebenszeichen seines Elternprozesses entstand. Bis dahin kann die ID niemand anderem gehört haben. Außerhalb von Windows zählt die Prozessgruppe. Startzeiten haben dort eine Toleranz von zwei Sekunden, weil `ps` sie auf ganze Sekunden kürzt.

Ausgenommen sind Benutzerterminals, kurze lokale Git-Schritte und die Windows-Abfrage des Codex-Installationsorts. Die Abfrage endet nach höchstens sechs Sekunden.

`core/process-system.ts` enthält alle Systemaufrufe. Ein Abbruch läuft in vier Schritten:

1. `taskkill` oder das Beenden der Prozessgruppe. Scheitert das, endet das Programm über sein eigenes Handle.
2. Zwei Sekunden nach dem Start und danach alle zehn Sekunden hält NEXUS die Unterprozesse in der Tabelle `processes` fest. Sie bleiben damit auch nach einem Absturz zuzuordnen.
3. Nach jedem Abbruch gleicht NEXUS Kennung, Startzeit und Herkunft ab und beendet, was übrig ist, bis zu sechsmal. Danach gilt ein Prozess als nicht beendbar und wird genannt.
4. Gibt der Windows-Dienst keine Auskunft, liest NEXUS die Prozessliste direkt vom System. Bleibt auch das ohne Antwort, folgt nach 30 Sekunden ein neuer Versuch.

`processes.busy` schließt diese Nachkontrolle ein, `processes.running` zählt nur laufende Programme. Vor Neustart oder Update gilt `busy`.

## N03 bis N05 · Updates

`core/update.ts` wählt ein Release aus, lädt es und übergibt es dem Installationsprogramm. `core/signer.ts` enthält die Regel für den Zertifikatswechsel, die auch `scripts/check-signed.cjs` nutzt. Den Ablauf mit Sperren, Sicherung und Notstopp steuert der Kanal `update-app` in `core/main.ts`. `scripts/nexus-signed.cjs` ist die getrennte Konfiguration für signierte Pakete.

Dauerhafte Animationen gehören in eine eigene Ebene, sonst zeichnet das ganze Fenster langsamer. Oberflächentests, die die Eingabe brauchen, rufen zuerst `enterComposer` auf, weil neue Profile mit der Startseite beginnen.

## K12a · Lokale Werkzeuge

`shared/local-tools.ts` legt Schemas, Rechte und Zeitlimits fest, `core/local-tools.ts` führt aus. Projekt und Profil wählt nur der Hauptprozess.

## M04 · Geheimnisse

core/secrets.ts verwaltet Referenzen in SQLite und verschlüsselte Dateien im Profilordner. Die Systemfunktion wird als `Vault` übergeben, Tests nutzen einen Ersatz. shared/secrets.ts enthält Anbieterliste, Statusform und Erkennung bekannter Schlüsselformate für Fehlertexte und Exporte.

## M03 · Schema und Profilsicherung

core/schema.ts hält die Schemaversion des lokalen Profils in `PRAGMA user_version`. core/history.ts richtet alle Speichermodule in einer Transaktion ein. core/backup.ts nutzt die Backup-Schnittstelle von SQLite, die einen konsistenten Stand liefert und Zeilennummern erhält. Darauf beruht die Reihenfolge in Listen. Das Manifest wird zuletzt geschrieben, eine abgebrochene Sicherung ist dadurch ungültig. Teamserver und Desktop-Profil haben getrennte Formate.

## K02b · Grenzen vor dem nächsten Start

Im einzigen Desktop-Hauptprozess folgen Prüfung und Eintrag synchron. Profil, Projekt oder „ohne Projekt“ und die Grenze je Auftrag gelten gleichzeitig. Die Auftrags-ID gruppiert Entwurf und Prüfung, alle Ziele einer Chatnachricht oder alle Versuche derselben Aufgabenkarte inklusive Wiederaufnahme. Jeder Dateivorschlag ist ein eigener Auftrag.

Eine Regel pro Bereich speichert Aufrufe, Token und gemeldete USD. Null deaktiviert den jeweiligen Grenzwert. Das Zeitfenster läuft ab Startzeit rückwärts über 1, 24, 168 oder 720 Stunden oder umfasst alle Einträge. Fehlende Messwerte sperren den nächsten passenden Versuch bei aktivem Limit. Ohne USD-Unterstützung ist schon der erste Start mit Geldlimit gesperrt. Bereits laufende Aufrufe können Grenzen überschreiten. Reservierungen und Kalenderbudgets folgen in K14.

## K02a · Lokales Verbrauchsprotokoll

Die Tabelle model_calls erhält pro gestartetem Adapterversuch eine Zeile. Aufträge, Chatnachrichten und Aufgaben verwenden ihre jeweilige ID, Dateivorschläge eine eigene zufällige ID. Projektbezug beim Start aus Aufgabe, fortgesetztem Auftrag, beantworteter Nachricht oder Datei übernehmen. Spätere Änderungen schreiben die Historie nicht um.

Eine Abschlussmeldung aktualisiert dieselbe Zeile. Beim nächsten Start markiert NEXUS offene Zeilen einmalig als unterbrochen. Fehlende Werte bleiben NULL. Gemeldete USD sind Anbieterangaben und keine bestätigte Rechnung. Aufgabenzähler dienen weiterhin der Wiederaufnahme und werden nie zum Protokoll addiert. Vor K02 liegende Aufrufe lassen sich nicht zuverlässig rekonstruieren.

## K01 · Fähigkeiten zur Laufzeit

shared/capabilities.ts verbindet Anbindungsart und aktuellen Prüfstatus. Die CLI-Hilfe muss die benötigten Pflichtoptionen enthalten. Für optionale Modellkennungen und Denkstufen gelten die deklarierten Schalter und die im jeweiligen Hilfeabschnitt genannten Stufen. Das Konto kann einzelne Modelle weiter einschränken. Lokale Listen und Stufen kommen aus der Modellerkennung. Vor Ausführung prüft der Adapter erneut. Früher gespeicherte Kennungen bleiben erhalten.

Streaming und Abbruch sind Eigenschaften der vorhandenen Adapter. Tokenzahlen und Claude-USD sind optionale Rückmeldungen. Fortsetzungen nutzen ausgewählten NEXUS-Kontext ohne native dauerhafte Anbietersitzung. API-Schlüssel sind noch deaktiviert. Keine Datenbankmigration.

## Teamsynchronisierung

Ein NEXUS-Desktop bleibt mit seinem privaten Profil lokal. Der Teamserver läuft als separater Node-Prozess mit eigener SQLite-Datei. Ein Server bedient einen Arbeitsbereich. Der Renderer erhält Textdaten über die geprüfte IPC-Brücke. Der Hauptprozess sendet an den bestätigten Endpunkt. Die Datenformen stehen in `shared/collab.ts`. Die UI fragt den Server nur bei geöffnetem Dialog regelmäßig ab. Schreibvorgänge prüfen ID und erwartete Version in einer SQL-Anweisung. Ein gelöschter Datensatz behält ID und Versionszähler, damit veraltete Clients ihn nicht erneut einfügen.

## Workbench und Ergebnisbibliothek

Die Kartenübersicht lädt über `task-cards` nur die benötigten Felder. Beim Öffnen und bei Versionswechseln lädt `read-task` die vollständige Aufgabe. Erst nach Übernahme der Formulardaten wird der Dialog sichtbar.

`core/result-worker.ts` durchsucht die SQLite-Daten des lokalen Profils in Blöcken zu 64 Einträgen. Eine neue Suche beendet den bisherigen Worker. Der Cursor verwendet Zeitpunkt, Typ und ID. Die Oberfläche erhält höchstens 25 Vorschauen je Seite. Die Zuordnung in `result_projects` speichert Referenzen ohne Textkopien. Beim Vergessen eines Projekts entfernt SQLite seine Zuordnungen. Die Suche liest die Originaldaten erneut, weshalb die Laufzeit mit dem Bestand wachsen kann.

## Beta J07 · Push

core/git-remote.ts (Klasse GitRemote) bündelt die Netzlogik: syncInfo, fetch, pull, previewPush und push. core/git.ts delegiert diese Methoden und behält Status, Index, Commit, Branches und Diff. GitRemote nutzt einen Host für Projektprüfung, gesperrte Ausführung, Basisargumente, Status und gemeinsame Vorschau-Invalidierung. previewPush bindet eine einmalige Referenz an Projekt, Branch, HEAD, Remote, Adresse, Ziel-Branch, Remote-Tracking-Commit und Anzahl ausgehender Commits sowie bis zu 50 Commits mit Kurztext; ohne Upstream wird der gleichnamige Remote-Branch mit --set-upstream eingerichtet. push prüft die Bindung erneut, führt git push mit explizitem RefSpec ohne +, ohne --force, ohne Hooks, Submodule, Tags oder Signatur aus und bestätigt den Erfolg per ls-remote --refs durch Vergleich der Commit-ID; Abweisungen lassen den lokalen Commit unverändert. shared/project.ts beschreibt GitPushCommit, GitPushPreview, GitPushResult und gitPushRequest; core/preload.ts und core/main.ts verbinden git-push-preview (nur lesen) und git-push (Projects.requireWrite, gesperrt bei Klon oder aktivem Auftrag). ui/git-tab.tsx enthält den Git-Reiter mit Remote und Abgleich und der Push-Bestätigung; ui/workspace.tsx bettet ihn ein und zeigt weiterhin Editor und Diff.

## Beta J06 · Fetch und Pull

core/git.ts ergänzt syncInfo, fetch und pull. syncInfo liest den Upstream über for-each-ref (%(upstream:remotename), %(upstream:remoteref)), die Remote-Adresse über remote get-url und prüft sie mit cloneSource; es gibt keine Netzabfrage. fetch und pull laufen über die vorhandene Warteschlange locked; pull führt zuerst fetch aus und prüft danach Sauberkeit, Branch und HEAD, zählt die Commits in beide Richtungen mit rev-list --count und übernimmt nur bei ahead=0 und behind>0 per merge --ff-only --no-edit --no-verify --no-autostash --no-overwrite-ignore gegen die Commit-ID des Remote-Branches. run unterstützt für Netzbefehle userConfig (globale und System-Konfiguration für Anmeldung, GIT_TERMINAL_PROMPT=0 bleibt) und timeoutMs (120 s); die Protokolle bleiben auf https, ssh und file beschränkt. shared/project.ts beschreibt GitSyncInfo, GitFetchResult und GitPullResult; core/preload.ts und core/main.ts verbinden git-sync (nur lesen), git-fetch und git-pull (Projects.requireWrite, gesperrt bei Klon oder aktivem Auftrag). ui/workspace.tsx zeigt den Bereich Remote und Abgleich mit Abrufen und Fast-forward und setzt nach Fast-forward Editor, Diff, Index- und Commit-Zustand zurück.

## Beta J05 · Branches

core/git.ts ergänzt branches, createBranch, switchBranch und parseBranches. branches kombiniert den Status mit for-each-ref über refs/heads und liefert GitBranches (current, detached, commit, branches mit Name, Commit, current, Upstream). createBranch legt mit git branch --no-track -- <name> HEAD an, ohne zu wechseln. switchBranch prüft sauberen Status und wechselt mit git switch --no-guess; Status und Branchliste werden nach jeder Aktion frisch gelesen. shared/project.ts beschreibt GitBranch, GitBranches, GitBranchResult, gitBranchRequest und validBranchName. core/preload.ts und core/main.ts verbinden git-branches, git-create-branch und git-switch-branch; ui/workspace.tsx zeigt im Reiter Git die Branchliste, das Anlageformular und die Wechselaktion und prüft offene Editorentwürfe vor dem Wechsel.

## Beta J04 · Gezielt vormerken und committen

core/git.ts erweitert Git um stage und commit. stage vergleicht den Index vor und nach git add, merkt sich die in dieser Sitzung vorgemerkten Pfade je Projekt und liefert GitIndexDiff (before, after, added, removed, foreign, sensitive) zurück. commit prüft die bestätigte Liste gegen den frischen Index, liest die Git-Identität nur lesend und führt commit mit abgeschalteten Hooks aus. shared/project.ts beschreibt GitStageResult, GitCommitResult, gitStageRequest und gitCommitRequest und enthält die gemeinsame sensible Namensprüfung sensitiveName und sensitivePath, die auch core/projects.ts nutzt. core/preload.ts und core/main.ts verbinden git-stage und git-commit; ui/workspace.tsx zeigt Auswahlkästchen, Indexvergleich, Marken und das zweistufige Commitformular.

## Beta J3 · Repository öffnen und klonen

core/clone.ts (Klasse Clones) kapselt Quellenprüfung, Zielprüfung und den Git-Aufruf zum Klonen. shared/project.ts beschreibt cloneRepo und erweitert ProjectApi um cloneRepo, cancelClone und pickCloneTarget; core/preload.ts und core/main.ts verbinden die Kanäle clone-repo, cancel-clone und pick-clone-target. Nach erfolgreichem Klon meldet Clones den Zielordner über Projects.add als Projekt an, sodass Identitätsprüfung und Schreibschutz greifen. core/main.ts bricht einen laufenden Klon beim Schließen des Fensters ab. ui/workspace.tsx zeigt im Projektfenster das Klonformular; die Git-Leselogik in core/git.ts bleibt unverändert.

## Beta M1/M2 · Zentrale Rechteprüfung und Datei- und Prozessgrenzen

shared/api.ts beschreibt 15 Rechte als Teil der Positionsrichtlinie (policy); elf neue Felder ergänzt der Parser mit „deny“, bestehende Zeilen bleiben ohne neue Freigaben gültig. core/rights.ts (Tabelle project_rights) ist die zentrale Entscheidung je Rolle, Projekt und Recht: Projektabweichung vor Richtlinie der Position, sonst verboten. Roster, Chat, TaskRunner und Proposals rufen Rights.level statt role.policy direkt zu lesen. shared/project.ts beschreibt ProjectRight und projectRight; die Kanäle project-rights und save-project-right verbinden den Reiter Rechte in ui/workspace.tsx mit dem Hauptprozess. Der Vorschlagsablauf in core/proposals.ts prüft Datei- und Kontextrechte mit Projektbezug. core/git.ts prüft .git-Dateien auf ein Ziel im Projekt und die Projektidentität vor und nach dem Aufruf; core/projects.ts sperrt besondere Dateirechte und weitere Schlüsselnamen.

## Beta J2 · Git-Ansicht und Diff

core/git.ts erweitert das Git-Modul um diff: Ein Statusabgleich prüft Pfad und Änderungsart, --numstat trennt Binärdateien, danach liest git diff den Patch (Index, Arbeitsbaum oder --no-index für neue Dateien). shared/project.ts beschreibt GitDiff und gitDiffRequest; der Kanal git-diff liefert die Daten an den Renderer. ui/workspace.tsx gliedert den Projektbereich in die Reiter Dateien und Git; die Diff-Ansicht nutzt dieselbe rechte Spalte wie der Editor und lässt Entwürfe unberührt.

## Beta J1 · Git-Status lesen

Die Git-Logik liegt in einem eigenen Hauptprozessmodul core/git.ts. Projects.root liefert den geprüften Projektstamm zu einer registrierten ID. Der Status wird mit `git status --porcelain=v2 --branch -z --untracked-files=all` gelesen und in shared/project.ts typisiert. Branch, Upstream und Einträge gelangen als Daten über den Kanal git-status zum Renderer. Die Oberfläche nutzt den Kanal ab J02; Prozessaufrufe bleiben allein im Hauptprozess.

## Beta F1 · Datenbasis für das Dashboard

SQLite projiziert nur die benötigten Felder aus den aktuellen Karten. Pro Karte zählt der letzte gespeicherte Planlauf. Ereignisse enthalten kumulierte Zwischenstände und dürfen nicht addiert werden. Laufende Aufrufe liefern bis zum Abschluss keine vollständigen Token- und Kostensummen.

## Beta E2 · Vorlagen und Aufgabenbeschreibung

Die Tabelle position_briefs ergänzt vorhandene Positionen über deren ID. Ein SQLite-Savepoint hält Änderungen an beiden Tabellen zusammen. Weglassen der Beschreibung lässt vorhandenen Text bestehen, eine leere Eingabe entfernt ihn. Die Beschreibung dient der Orientierung bei der Besetzung.

## 8c · DMG-Bau und plattformübergreifende Paketprüfung einrichten

Der Workflow NEXUS packages nutzt festgelegte Action-Commits mit lesendem Repository-Zugriff. Windows installiert das NSIS-Paket in einen temporären Pfad. macOS baut je Prozessorarchitektur eine DMG und prüft das kopierte Programm. Artefakte stehen nach erfolgreichem Job sieben Tage im Workflow bereit. Änderungen an Paketdateien auf main und manuelle Starts lösen die Jobs aus.

## 8b · Windows-Installer und Paketprüfung erstellen

electron-builder erzeugt einen benutzerbezogenen NSIS-Installer für Windows x64. Der Terminaldienst verwendet im Paket einen beschreibbaren Ordner im lokalen Profil. Die nativen PTY-Dateien liegen außerhalb des ASAR-Archivs. release ist vom Git-Index ausgeschlossen.

## 8a · Vorschau entkoppeln und Stabilität prüfen

Ein separater IPC-Kanal transportiert vorläufigen Antworttext. Dadurch lösen Teilantworten keine erneute Datenbankabfrage für Graph und Board aus. Neue Wissenseinträge überspringen die unnötige Suche nach einer alten Indexzeile. Speicherfehler beim Start liefern einen Hinweis zum Sichern des Profilordners.

## 7c · Freigegebene Quellen für Aufträge auswählen

Für neue Direktaufträge und Reviews wählt der Benutzer bis zu acht Einträge mit maximal 24.000 Zeichen inklusive Metadaten. Die Auswahl ist auf einen Auftrag begrenzt. Der Hauptprozess prüft Profil, Position, Kontextrecht, Bereich und exakte Revision für jeden Teilnehmer. Folgefragen prüfen die vererbten Verweise erneut, ohne das Wissen erneut anzuhängen.

## 7b · Querverweise, Wissensgraph und JSON-Austausch verbinden

Rückverweise werden aus den aktuellen Links ermittelt. Löschen bereinigt eingehende Links als neue Revision. Im Graphen erscheinen nur manuell markierte Titel und Tags sowie Verweise zwischen sichtbaren Einträgen. Der Export enthält aktuelle Fassungen und interne Links der Auswahl. Beim Import erhalten alle Kopien neue IDs. Profilgebundene Bereiche wechseln in Projektwissen.

## 7a · Lokales Wissen versionieren und durchsuchen

Neue Tabellen speichern Metadaten, Revisionen und einen FTS5-Index der aktuellen Fassungen. Die Bibliothek trennt Projekt, Agent, Position, Organisation, Präferenzen und Entscheidungen. Freigaben werden explizit nach Profil-ID vergeben. Bei Modellwechsel bleibt der Eintrag erhalten.

## 6d · Zeitleiste und schreibgeschütztes Replay mit Export

Beim Öffnen der Zeitleiste wird die gefilterte Ereignisfolge chronologisch eingefroren. Die Wiedergabe zeichnet nur den bereits erreichten Teil und zeigt daneben Ereignisse oder die adressierten Chatbeiträge. Die Geschwindigkeit steuert den Abstand zwischen Schritten. Aktuelle Zustellstatus und undatierte Beziehungen bleiben außen vor. Mehrere Empfänger erzeugen mehrere Ansichten einer Nachricht. Exportiert werden die gefilterten Einträge als JSON, Markdown, HTML oder CSV.

## 6c · Sieben Graphansichten und kombinierbare Filter ergänzen

Global, Agenten, Organisation, Aufgaben, Wissen, Live und Lokal teilen dieselbe Datenbasis. Artefaktzeilen und explizite Hashtags auf Karten verbinden Dokumentverweise und Aufgaben. Zeitfilter zeigen nur datierte Beziehungen. Live umfasst fünf Minuten und laufende Zustellungen. Maximal 500 Knoten und 3.000 Kanten werden gleichzeitig gezeichnet, der Suchindex umfasst die vollständige gefilterte Auswahl.

## 6b · Interaktives Netzwerk mit WebGL darstellen

Sigma 3 zeichnet die Graphology-Daten. ForceAtlas2 ordnet die Knoten an. Je Paar bündelt eine Kante beide Richtungen mit allen Einzelereignissen. Stärke und Größe spiegeln Verbindungszahl und Aktivität wider. Neue Nachrichten lösen gerichtete Impulse aus.

## 6a · Graphdaten aus lokalen Ereignissen ableiten

Die lesende Graphabfrage trennt aktuelle Zuordnungen von datierten Ereignissen. Sie verbindet gespeicherte Adressaten, Direktaufträge, Reviewstarts, Aufgaben und Entscheidungen über IDs. Neue Aufgabeneinträge enthalten Status, Titel, Zähler und bei Agentenschritten das beteiligte Profil. Für frühere Reviews ohne Startzeit dient eine vorliegende Antwort als Beleg und der Entwurfszeitpunkt als Näherung.

## 5f · Aufgaben pausieren und vom Checkpoint fortsetzen

Jeder Schritt speichert die bisherige Ausgabe, Besetzung und Zähler in SQLite. Pausieren und reguläres Schließen beenden den aktiven Aufruf. Ein verwaister Checkpoint wird beim Öffnen als pausiert markiert. Bei unklarem Prozessende zählt die Zeit bis zum nächsten Öffnen vorsorglich mit, Token und USD bleiben unbekannt. Die Fortsetzung überspringt gespeicherte Antworten.

## 5e · Agentenergebnisse freigeben und Rückfragen klären

Jeder Lauf setzt Kriterien voraus. Beginnt eine Antwort mit `KLÄRUNG:`, hält die Verarbeitung an. Ein eigener Entscheidungskanal prüft Version, Vollständigkeit und Bestätigung. Entscheidung und Begründung erscheinen im Verlauf.

## 5d · Laufzeit und gemeldeten Verbrauch begrenzen

Je Lauf gelten standardmäßig neun Aufrufe, 600 Sekunden und ein Prozess gleichzeitig. Zeitablauf bricht das Signal ab. Token und USD werden zwischen Schritten verglichen. Codex meldet Eingabe inklusive Cache, bei Claude zählen zusätzlich Cache-Lese- und Schreibwerte.

## 5c · Voraussetzungen und unabhängiges Review prüfen

Vor Start und Abschluss durchsucht der Hauptprozess alle Voraussetzungen. Zyklen werden schon beim Speichern abgewiesen. Ein optionales separates Prüfprofil erhält die Beiträge zusammen bis 48.000 JSON-Zeichen. Geänderte Inhalte entwerten die Prüfung.

## 5b · Unteraufgaben passenden Profilen zuweisen

Die lokale Planung zerlegt die Liste zeilenweise und vergleicht Wörter mit Profilnamen, Positionen und Rollenhinweisen. Eine manuelle Auswahl hat Vorrang. Der Runner verarbeitet bis zu acht Schritte seriell und protokolliert Teilantworten.

## 5a · Lokales Kanban-Board

Neun Zustände erscheinen in fünf Spalten. SQLite speichert Felder und Ereignisse je Karte mit Versionsprüfung. Der Abschluss verlangt Ergebnis, Kriterien und Bestätigung. Chat und Artefakte sind Verweise.

## 4d · Automatische Aufgabenübergabe mit Abbruchgrenzen

Die Auswahl vor dem Start bestimmt die Reihenfolge. Die erste Zustellung und der feste Plan werden zusammen gespeichert. Jede weitere Zustellung entsteht in derselben Transaktion wie das vorherige Ergebnis. Der nächste Empfänger erhält Nutzerauftrag, optionales Zitat und genau das letzte Ergebnis. Keine Rekursion über Antworten.

## 4c · Erwähnungen, Weitergabe und Threads

Die Oberfläche und der Hauptprozess lösen dieselben Erwähnungen gegen die Raumliste auf. Der Hauptprozess vergleicht die Zielmenge mit den übergebenen IDs. Antworten bilden einen Baum über die ID der zitierten Nachricht. Ausgewählte Agentenantworten werden aus der Datenbank geladen und im Folgeauftrag mit Herkunft gekennzeichnet.

## 4b · Direkt- und Gruppenchats

Ein Raum bindet bis zu acht Profil-IDs mit Namen, Position und Anbieter. Die Zustellung erfolgt nacheinander. Nur ein explizites Antwortzitat wird mitgesendet. Chat und bisherige Aufträge teilen die laufende Ausführungssperre und den Stopp.

## 4a · Persistente Nachrichten und Zustellungen

MessageBus speichert Räume, Mitglieder, Nachrichten und Zustellstatus in SQLite. Pro Nachricht und Empfänger ist eine Zustellung zulässig. Eine lokale Transaktion verbindet Antwort und Abschluss. Nachricht und Aufgabe haben IDs, Priorität und Verweise. Das Projekt ist vorerst der lokale Arbeitsbereich.

## 008 · Modell, Profilstatus und Organisationsstruktur

Die Migration prüft vorhandene Spalten über PRAGMA table_info. Sie ergänzt agents um model und state sowie positions um unit und policy in einer Transaktion. Bestehende Profile bleiben aktiv und verwenden den CLI-Standard. Bei fehlender Richtlinie gilt für alle drei Aktionen „Vorher fragen“. Frühere Auftragskopien bleiben unverändert.

Organisationseinheiten liegen in units mit einer optionalen Eltern-ID. Beim Speichern wird die Elternkette bis zur Wurzel überprüft. Eine Einheit kann mehrere Positionen enthalten. Die Position bestimmt die Rechte. Es gibt keine implizite Vererbung aus übergeordneten Einheiten.

Der Hauptprozess prüft Profile und Richtlinien beim Erstellen des Auftrags. Er bündelt ausstehende Freigaben in einem nativen Dialog. Bei Ablehnung oder einem Verbot wird die SQLite-Transaktion zurückgerollt. Während des Auftrags sind Änderungen über save-team gesperrt. Die Modellkennung ist ein separates Argument der jeweiligen CLI. Ein leeres Feld lässt die Anbieterwahl unverändert. Gespeichert wird die angeforderte Kennung, nicht die tatsächliche Modellversion hinter einem Alias.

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
