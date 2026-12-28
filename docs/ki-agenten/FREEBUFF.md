# NEXUS · Arbeitsliste ab Beta 7

Gemeinsame Aufgabenliste für Codex, Claude Code, Freebuff und beide Entwickler. Es gelten die Regeln in [AGENTS.md](../../AGENTS.md). Die Korrekturen R1 bis R7 stehen unten in der [Gegenprüfung](#gegenprüfung-j01-bis-j05), weitere Befunde in den [offenen Punkten](../reviews/BETA8-OFFENE-PUNKTE.md).

**Basis** [3827584](https://github.com/umutlocke/NEXUS/commit/3827584) · 0.9.0-beta.7 · Windows x64, macOS arm64 und x64. Das ist eine Lückenliste mit vorgeschlagener Reihenfolge. Die folgenden Betas sind Planung. Keine Freigabe für automatische Ausführung, Modellkosten oder Veröffentlichung.

## In einer Minute anfangen

1. Freebuff selbst im lokalen NEXUS-Repository öffnen. Keine Profile, privaten Chats, Zugangsdaten oder Datenbanken hochladen. Für einen fremden Dienst nur dafür freigegebene Projektinhalte verwenden.
2. Den Text aus [FREEBUFF-START.txt](FREEBUFF-START.txt) einfügen. Dort `KENNUNG` durch den gewünschten Auftrag ersetzen. J01 bis J05, M01 und M02 sind fertig. Für einen reinen Dokumentationsauftrag die gewünschte Kennung ausdrücklich nennen.
3. Pro Sitzung eine Zeile bearbeiten. Nur diese Einleitung, die passende Tabelle und die betroffenen Dateien lesen. Lange historische Protokolle nach Stichwort oder Kennung durchsuchen. Wenn ein Punkt groß wird, den kleinsten testbaren Teil als z. B. J04a dokumentieren. Keinen kompletten Projektverlauf in den Chat kopieren.
4. Eine Aufgabe erst nach geprüftem Ergebnis abhaken. Den Stand in der ersten Spalte durch `fertig`, `teilweise` oder `blockiert` ersetzen, die Kennung beibehalten und den Nachweis in HANDOVER.md eintragen. Kommt parallel ein Commit des anderen Entwicklers hinzu, dessen Arbeit erhalten und die betroffenen Tests erneut ausführen.

**Leseschlüssel** · P0 ist eine Voraussetzung oder Freigabeprüfung. P1 gehört zum angestrebten Funktionsumfang. P2 ist ein späterer Ausbau. „Prüfen“ bedeutet, dass es bereits eine Grundlage gibt. Nur die belegte Lücke ergänzen. Einträge mit „Mensch“ brauchen eine persönliche Entscheidung, Zugang oder einen echten Rechner. Für die erste produktive Version gilt [PROJECT_SPEC.md §19](../planung/PROJECT_SPEC.md), nicht die Zahl der erledigten Zeilen.

## Was bereits vorhanden ist

- Electron, React, TypeScript, SQLite, Zod, abgesicherte IPC-Brücke, Teams, bearbeitbare Positionen, Profilaustausch, Direkt- und Gruppenchat, Threads und begrenzte Übergaben.
- Kanban, Abhängigkeiten, Review, Freigaben, Rückfragen, Checkpoints, Verbrauchsgrenzen, Graph mit sieben Ansichten und PNG-Export, Wissen mit Versionen, Dashboard, Benutzerterminal und Beta-Berichte.
- Codex CLI und Claude Code haben frühere Windows-Livetests. Ollama und LM Studio sind angebunden. Skills, lokale Grundrechenarten, automatische Board-Modellwahl und eine begrenzte Abstimmung sind vorhanden. Freebuff wird manuell bedient. Keine automatische Terminaleingabe oder Auswertung seiner Sitzung.
- [Beta 7](../beta/BETA7.md) speichert mehrere Ordnerverweise, bietet Explorer, UTF-8-Editor, Vergleich, eine Rücknahme und Vorschläge für eine Datei. Ein Projektwechsel isoliert bisher weder Aufgaben noch Wissen oder Chats. Schreibfreigaben gelten pro Sitzung. Keine automatische gemeinsame Datenbank.
- [Paketlauf Beta 7](https://github.com/umutlocke/NEXUS/actions/runs/52145068403) auf drei Plattformen bestanden. Am Basisstand 167 lokale Tests in 26 Dateien. Die Paketdialoge waren simuliert. Ein erfolgreicher Adaptertest zählt nicht als Live-Abnahme. Beim Abgleich keine offenen GitHub-Issues oder Pull Requests. Persönliche Berichte und unbekannte Fehler können weitere Punkte ergeben.

## Regeln für jeden Auftrag

- Zuerst AGENTS.md beachten, `git fetch origin main`, `git status -sb`, `git log -3 --oneline` prüfen. Bei unklaren fremden Änderungen den betroffenen Bereich auslassen und die Kollision melden. Kein Force-Push, Reset, automatisches Auflösen von Konflikten oder pauschales Staging.
- Vor Änderungen betroffene offizielle Schnittstellen und installierte Versionen prüfen. Bestehende Module ergänzen. IPC im Hauptprozess strikt validieren, Renderer ohne Node-Zugriff lassen. Tests mit temporären Ordnern, künstlichen Daten und Testadaptern. Keine echten Provider-Aufrufe, bezahlten Fallbacks, Schlüssel, Telemetrie oder externen Test-Pushes ohne gesonderte Freigabe.
- Bei jedem abgegrenzten Zwischenstand zuerst gezielt testen. Vor dem Commit `npm run build`, `npm test` und `git diff --cached --check` ausführen. In PowerShell ggf. `npm.cmd` nutzen. Für frische Arbeitskopien Node 26 und `npm ci`. Dateitests benötigen echte Verknüpfungen in einem temporären Verzeichnis. Blockierte Tests als offen nennen.
- HANDOVER.md mit Ausgangscommit, Entscheidungen, Fehlversuchen und nächstem Schritt ergänzen. UMSETZUNG.md mit tatsächlichen Ergebnissen und Grenzen, CHANGELOG.md mit sichtbaren Änderungen, ROADMAP.md bei Phasenwechsel aktualisieren. Bei Rechten oder IPC auch SECURITY.md und bei Architekturänderungen ARCHITECTURE.md pflegen. Neue Bedienung in README.md und Beta-Anleitung erklären.
- Nur zugehörige Dateien nach Sichtprüfung committen. Für freigegebene Repository-Arbeiten wie bisher jeden geprüften Zwischenstand inklusive Doku auf GitHub sichern. Vor dem Push erneut fetch und `git merge-base --is-ancestor origin/main HEAD` prüfen. Bei Abweichung beide Arbeiten erhalten und neu testen. Auf dem vereinbarten main-Branch `git push origin main`, danach `git rev-parse HEAD` mit `git ls-remote origin refs/heads/main` vergleichen. Blockierte Pushes offen melden. Dies gilt für die Entwicklung von NEXUS. In der App selbst braucht jeder externe Git-Schreibvorgang eine eigene ausdrückliche Nutzeraktion.
- Bei einer neuen Paketversion Version und Lockdatei zusammen ändern, Upgrade-Test für den Vorgänger erweitern, temporäres Altprofil prüfen, alle Jobs aus .github/workflows/packages.yml und Downloads kontrollieren. Erst erfolgreiche Pakete in BETA.md verlinken. Keine Binärdateien ins Git legen.

## Gegenprüfung J01 bis J05

Prüfbericht gegen Stand a87c844 (Windows, getrennte Kopie), temporäre Repositories mit künstlichen Inhalten. R1 und R2 sind kritische Fehler und behoben. R3 bis R7 sind umgesetzt; Build und 225 Tests in 29 Dateien bestehen. Die Mehrfachprüfung von R7 ist unter Windows bestanden, unter macOS steht sie aus. J06 wurde nicht begonnen.

| Kennung und Stand | Ziel | Umsetzung und Nachweis |
|---|---|---|
| R1 · fertig · P0 | J05 · Ignorierte Dateien schützen | git switch nutzt --no-overwrite-ignore; Kollision und fehlende Option brechen ohne Änderung ab. Regressionstest prüft Datei, HEAD, Index und leere Ablage. |
| R2 · fertig · P0 | J04 · Bestätigten Inhalt binden | Vorschau (previewCommit) bindet Referenz an Projekt, HEAD, Indexeinträge mit Modus und isolierten Baum; Commit prüft erneut, nutzt commit-tree und CAS-update-ref ohne Indexänderung. Fremde Teilvormerkungen werden als exakte Indexeinträge erkannt und nicht überschrieben; Schreiboperationen je Repository serialisiert. Tests für Inhalt, Modus, zusätzliche Datei, Umbenennung beidseitig, Teilvormerkung, Branchwechsel, Projektbindung und parallelen Commit. Der Modustest war unter Windows rot, weil chmod dort ohne Wirkung bleibt; er setzt den Modus jetzt direkt im Index. Am 28.12.2026 unter Windows bestätigt. |
| R3 · fertig · P1 | J01/J03 · Abweichende Git-Konfiguration | git clone setzt nur für den Checkout -c core.autocrlf=false -c core.eol=native; Benutzereinstellungen bleiben unverändert. Tests mit simulierter globaler autocrlf-Konfiguration prüfen LF, CRLF, .gitattributes, sauberen Status, echte Änderungen, Diff und Vormerken. |
| R4 · fertig · P1 | J04 · Sensible Namen | sensitiveName erkennt .env/.env.*/.envrc, .npmrc, weitere Schlüssel- und Konfigurationsnamen; Pfadabschnitte und beide Umbenennungsseiten werden geprüft. UI warnt vor Vormerken und Commit, Meldungen enthalten keine Inhalte. Tests für Unterordner, .env.production, .npmrc, Schlüssel, Umbenennung und Bestätigung. |
| R5 · fertig · P1 | J03–J05 · Freigabegrenzen klären | Projects.requireWrite gated git-stage, git-commit, git-create-branch und git-switch-branch im Hauptprozess; Freigabe umfasst Editor und Git-Schreiben und ist in Dialog, UI und Tooltip benannt, Agenten bleiben getrennt. Klonziel über bindCloneTarget an native Auswahl mit Pfad und Identität gebunden; Clones.run prüft Identität und Leerstand vor dem Start erneut. Tests für Schreibfreigabe, IPC-Ablehnung, freies/ausgewechseltes/belegtes Klonziel. |
| R6 · fertig · P2 | J05 · Branch und Tag mit identischem Namen | Branchliste nutzt %(refname) und entfernt refs/heads/ gezielt; Upstreams aus %(upstream). Test mit Branch other und Tag other prüft Anzeige, aktive Markierung und Wechsel hin und zurück. |
| R7 · teilweise · P2 | J02 · Windows-Test stabilisieren | Git-Prozess wird nach Ausgabelimit mit SIGTERM beendet, nach 200 ms mit SIGKILL eskaliert und exit sowie close werden abgewartet. Temporäre nexus-index-/nexus-git-Ordner werden nur im eigenen tmpdir-Bereich mit begrenzten Wiederholungen und klarer Fehlermeldung entfernt. Regressionstest zuerst (vorher 4539 ms und Markierung vorhanden), jetzt 225 Tests grün, R7-Test fünfmal auf Linux wiederholt. Am 28.12.2026 unter Windows in sieben von sieben Läufen bestanden. [Paketlauf b1f76a6](https://github.com/umutlocke/NEXUS/actions/runs/52280106443) bestand mit je einem R7-Lauf auf macOS arm64 und x64. Die Wiederholungsserie steht aus. |

## Empfohlener Weg

R1 bis R6 sind behoben. Der nächste Punkt aus Beta 8 ist **J06**. Die Mehrfachprüfung von **R7** unter macOS bleibt offen. A01 bis A04 parallel als persönliche Prüfungen vorbereiten. Vor Git-Schreibzugriffen M01 und M02, vor Datenmigrationen M03, vor Bezahlzugängen M04 und K02 umsetzen. Zuerst Probleme mit Datenverlust, ungewollter Übertragung oder unerwarteten Kosten beheben. Die weiteren Zeilen sind unabhängig beauftragbar, soweit ihre Voraussetzungen erfüllt sind.

## Nachprüfen ab Beta 7

Vorhandene Abläufe aus BETA.md, BETA5.md, BETA6.md und BETA7.md wiederverwenden. Ergebnisse je Plattform und Version trennen.

| Kennung und Stand | Ziel | Umsetzung und wichtige Grenzen | Abnahme |
|---|---|---|---|
| A01 · offen · P0 | Zwei Praxisberichte · Mensch | Beide Entwickler testen das identische Paket mit eigenen Profilen, echten Dialogen und künstlichen Dateien. Die elf Prüfpunkte und Zusatzfälle zu Skills, Modellwahl und Editor getrennt erfassen. | Zwei bereinigte Berichte vergleichen, Abweichungen reproduzieren und als konkrete Fehler erfassen. |
| A02 · offen · P0 | Echte CLI-Kette · Mensch | Auf Windows und macOS nach gesonderter Kontingentfreigabe Direktauftrag, Codex/Claude-Review, Abbruch während der Ausgabe und Neustart kontrollieren. Frühere Windows-Abnahme als Referenz nutzen. | Plattform, Modell, Version, Verbrauch und Ergebnis festhalten. Zu schnelle Antwort lässt Abbruchprüfung offen. |
| A03 · offen · P1 | Lokale Modelle · Mensch | Ollama und LM Studio einzeln mit bereits lokal geladenem Modell prüfen. Leere Liste, Stopp, Streaming, lokales Review, Dienstausfall und fehlende Messwerte testen. | Mit „Nur lokal“ kein Online-Ersatz. Keine automatischen Downloads. Fehler sind verständlich. |
| A04 · offen · P0 | Abstimmung und Datei · Mensch | Mit freigegebenen Profilen Vorschlag, Zustimmung, Ablehnung, Budgetpause und Fortsetzen prüfen. An einer künstlichen Datei Anfrage ablehnen, verwerfen und anschließend bewusst speichern. | Keine ungeplanten Empfänger, keine automatische Speicherung. Original und Aufrufanzahl kontrollieren. |
| A05 · offen · P0 | Upgrade und Wiederherstellung | Kopie eines geschlossenen Testprofils verwenden. Ordner entfernt, Projekt verschoben, Schreibrecht entzogen, voller Datenträger und Absturz beim Speichern simulieren. | Altstand lesbar, kein stiller Datenverlust, Entwurf rettbar oder klare Fehlermeldung. M03 prüfen. |

## Beta 8 · Git und Zusammenarbeit

Start in core/projects.ts, shared/project.ts, core/main.ts, core/preload.ts und ui/workspace.tsx. Neue Git-Logik in einem eigenen Hauptprozessmodul. Pro Test ein temporäres Repository ohne echte Remotes.

| Kennung und Stand | Ziel | Umsetzung und wichtige Grenzen | Abnahme |
|---|---|---|---|
| J01 · fertig · P0 | Git-Status lesen | Nur registrierte Projekt-ID verwenden. Git über feste Argumentliste ohne Shell aufrufen. Vertrauenswürdige lokale Repos, keine Netzabfrage. Porcelain v2 mit NUL-Trennung und Branch-Daten auswerten. Noch keine Buttons zum Schreiben. | Tests für fehlendes Git, Nicht-Repo, leeres Repo, lokale Änderungen, Umbenennung, Konflikt, Leerzeichen und Unicode. Keine Änderungen an Dateien oder Index. |
| J02 · fertig · P1 | Git-Ansicht und Diff | Nach J01 Branch, Status und Aktualisierung anzeigen. Index, Arbeitsbaum und neue Dateien unterscheiden. Externe Diff-Helfer und Textkonverter deaktivieren. Größe und Binärdaten begrenzen. | Status stimmt mit Git überein. Umbenennungen verständlich. Keine Geheimnisse im Log. |
| J03 · fertig · P1 | Repository öffnen und klonen | Nach M01/M02 nur freigegebene Quellen und leeren Zielordner verwenden. Anmeldungen beim System belassen. Keine eingebetteten Tokens, keine automatischen Submodule. | Abbruch, falsche URL und belegtes Ziel lassen fremde Daten unangetastet. |
| J04 · fertig · P0 | Gezielt vormerken und committen | Nach J02 und M01/M02 einzelne Pfade auswählen. Index vor und nach Auswahl vergleichen. Fremde vorgemerkte Dateien und sensible Namen melden. Hooks als mögliche Codeausführung behandeln. | Zwei Entwickler simulieren. Commit enthält nur bestätigte Änderungen. Abbruch zerstört keine Vormerkung. |
| J05 · fertig · P1 | Branches | Lokale Branches anzeigen, erstellen und wechseln. Namen validieren. Offene Editorentwürfe und Änderungen vor Wechsel prüfen. Keine automatische Bereinigung. | Bei nicht gesicherten Änderungen bleibt der aktive Stand erhalten. Keine versteckte Ablage. |
| J06 · offen · P0 | Fetch und Pull | Remote und Branch vor Netzwerkzugriff anzeigen. Nach Fetch Abweichungen zeigen. Nur konfliktfreien Fast-forward anbieten. Keine automatische Zusammenführung. | Zwei lokale Klone mit gemeinsamem Test-Remote prüfen. Divergenz stoppt ohne Verlust. |
| J07 · offen · P0 | Push | Nach J04/J06 Ziel, Branch und ausgehende Commits bestätigen lassen. Kein erzwungener Push. Bei abgewiesenem Push lokalen Commit behalten. | Nur lokales Bare-Repo im Test. Erfolg durch Vergleich der Commit-IDs bestätigen. |
| J08 · offen · P1 | Konflikte | Basis, lokale und fremde Fassung getrennt zeigen. Manuelle Auflösung und erneute Versionsprüfung. Erst nach Sichtprüfung vormerken. | Text-, Lösch- und Binärkonflikt testen. Keine automatische Wahl einer Seite. |
| J09 · offen · P1 | Worktrees und parallele Agenten | Nach M01/M02 und J05 jedem freigegebenen Auftrag eigenen Branch und Worktree zuweisen. Besitz, offene Dateien und Abbruchzustand speichern. | Zwei Agenten bearbeiten dieselbe Datei isoliert. Übernahme nur über geprüften Vergleich. Keine automatische Löschung fremder Arbeit. |
| J10 · offen · P1 | Gemeinsame Konfiguration | Versioniertes, streng geprüftes Projektmanifest mit relativen Pfaden und stabiler Projektkennung. Lokale Konten, Secrets, absolute Pfade und Rechte ausnehmen. Import immer als Vorschau. | Zwei unterschiedliche Rechnerpfade ergeben dasselbe Projekt. Unbekannte Felder und Rechteausweitung abweisen. |
| J11 · offen · P1 | Wissen und Skills austauschen | Nach J10 nur ausgewählte freigegebene Texte mit Version und Herkunft abgleichen. Konflikte anzeigen. Importierte Anweisungen als Daten behandeln. | Zwei Kopien ändern denselben Skill. Konflikt sichtbar, private Entwürfe und SQLite bleiben lokal. |
| J12 · offen · P1 | Echte Projekttrennung | Nach M03 Projekt-ID an Aufgaben, Räume, Notizen, Graph und Verbrauch binden. Bestehende Daten zunächst als unzugeordnet erhalten. Zuordnung nur nach Vorschau. | Wechsel A/B zeigt keine fremden Inhalte. Gemeinsames Wissen nur nach Freigabe. Alte Verläufe bleiben lesbar. |
| J13 · offen · P1 | Editor ausbauen | Tabs, Syntaxfarben, Suche, Zeilennummern, präzisere Diff-Blöcke und Wiederherstellung ungesicherter Entwürfe. Kodierung, BOM, Zeilenenden und Dateirechte beachten. | Mehrere geänderte Dateien, gemischte Zeilenenden, externe Änderung und Neustart ohne stillen Verlust testen. |
| J14 · offen · P1 | Ordner und Dateioperationen | Nach M01/M02 Anlegen, Umbenennen, Verschieben und Löschen getrennt absichern. Papierkorb oder wiederherstellbare Sicherung bevorzugen. Keine rekursiven Agentenlöschungen. | Abbruch, Namenskollision, Link, gesperrte Datei und Rücknahme testen. Projektgrenze bleibt erhalten. |
| J15 · offen · P1 | Mehrdatei-Vorschläge | Nach J13 und M03 Änderungen pro Datei prüfen und auswählen. Vor dem Schreiben alle Basisstände prüfen. Rücknahmejournal für die gesamte Gruppe vorsehen. | Konflikt in Datei zwei verhindert unbemerkte Teilübernahme. Keine Schreibaktion allein durch Modelltext. |

## Beta 9 · Anbieter, Skills und Kosten

Betroffene Module sind core/providers.ts, core/local.ts, core/skills.ts, core/meter.ts, core/proposals.ts, shared/api.ts, shared/router.ts, shared/plan.ts, ui/skills.tsx und ui/routing.tsx.

| Kennung und Stand | Ziel | Umsetzung und wichtige Grenzen | Abnahme |
|---|---|---|---|
| K01 · offen · P0 | Anbieterfähigkeiten | Für jeden Adapter Anmeldung, Modellliste, Streaming, Abbruch, Sitzung, Fortsetzung, Denkstufen und Messwerte kennzeichnen. Unterstützte Funktion zur Laufzeit prüfen. Abo, lokal und API unterscheiden. | Nicht verfügbare Optionen sind deaktiviert. Alte Profile und Modellkennungen bleiben nutzbar. |
| K02 · offen · P0 | Verbrauch vollständig erfassen | Alle Aufrufe einschließlich Chats, Direktmodus, Wiederholungen, Abstimmung und Dateiangeboten separat zählen. Fehlende Werte als unbekannt führen. Grenzen pro Auftrag, Projekt und Zeitraum prüfen. | Kein Doppelzählen nach Neustart. Fehlende Kosten bei gesetztem Kostenlimit pausieren. Echte Kosten nicht aus ungesicherten Schätzungen ableiten. |
| K03 · offen · P1 | OpenAI API | Nach M04/K02 separaten Adapter mit expliziter Aktivierung, Modellauswahl, Streaming, Abbruch und Verbrauchsdaten bauen. Kein stiller Wechsel vom CLI-Abo. | Testadapter für Erfolg, ungültigen Schlüssel, Limit, Abbruch, Timeout. Kein bezahlter Standardtest. |
| K04 · offen · P1 | Anthropic API | Analog zu K03 mit eigenem Datenformat und getrennter Abrechnung. Cache-Anteile und unvollständige Antworten berücksichtigen. | Verbrauch und Abbruch korrekt, keine Veränderung der Claude-Code-Anmeldung. |
| K05 · offen · P1 | Kompatible Endpunkte | Nach M04 Zieladresse und Datenfluss bestätigen lassen. Lokale und externe Ziele unterscheiden, Weiterleitungen und Zertifikate prüfen. Modellkennungen mit Namensraum je Adapter validieren. | Keine Schlüsselweitergabe an fremde Ziele. Lokale Bindung bleibt wirksam. |
| K06 · offen · P2 | Gemini CLI und weitere Anbieter | Erweiterungspunkt mit Fähigkeitstests schaffen. Gemini CLI zuerst prüfen, OpenRouter als optionalen kompatiblen Anbieter bewerten. Nur offiziell unterstützte Schnittstellen verwenden. | Fehlender Anbieter blockiert bestehende Verbindungen nicht. Keine automatische Anmeldung oder Kontowechsel. |
| K07 · offen · P1 | Sitzungen und Reviews | Provider-Sitzung nur bei offizieller Unterstützung fortsetzen. Sonst bewusste Kontextauswahl beibehalten. Fest verdrahtete Review-Paare durch zulässige Rollen und Fähigkeiten ersetzen. | Profil-, Konto- und Anbieterwechsel prüfen. Kein alter Kontext an neue Empfänger ohne Freigabe. |
| K08 · offen · P1 | Sparsame Modellwahl | Aufgabentyp, benötigte Fähigkeiten, lokale Bindung, Kontextgröße und verlässliche Kosten gemeinsam bewerten. Erst nach Nutzerwahl auf andere Bereiche als das Board ausdehnen. | Einfache Rechnung bleibt lokal. Komplexer Schritt erhält passende Stufe. Vorschau nennt Grund, Grenzen und mögliche Empfänger. |
| K09 · offen · P1 | Ausfall und Ersatzmodell | Vorab erlaubten Ersatz bei Nichterreichbarkeit anbieten, von einer fachlichen Hochstufung unterscheiden. Bereits gestartete Aufrufe bei unklarem Ausgang nicht blind wiederholen. | Offline-, Quoten- und Timeoutfälle ohne Empfängerwechsel außerhalb der Freigabe oder verdeckte Kosten. |
| K10 · offen · P1 | Skill-Editor | Bestehendes Format skills/<id>/SKILL.md mit JSON-Kopfzeile erhalten. Anlegen, bearbeiten, deaktivieren, Versionen vergleichen und Import/Export ergänzen. Gemeinsame Änderungen über J11 veröffentlichen. | Ungültige, doppelte und zu große Einträge abweisen. Private Entwürfe bleiben lokal. Installierte App muss keine Paketdateien verändern. |
| K11 · offen · P1 | Skill-Auswahl | Schlüsselwörter um Aufgabenart, Berechtigungen und Kontextbudget ergänzen. Nutzer kann Vorschläge ausschließen. Version und tatsächlich gesendeten Inhalt vorher zeigen. | Ein geänderter Skill macht die alte Vorschau ungültig. Kein versteckter Werkzeugaufruf aus Skill-Text. |
| K12 · offen · P2 | MCP und Werkzeuge | Erst nach M01/M02 eine geprüfte Werkzeugliste mit Ein- und Ausgabeschema, Rechten und Zeitlimits einführen. Server einzeln freischalten. Keine automatische Aktivierung aus Projektdateien. | Nicht freigegebene Werkzeuge bleiben gesperrt. Abbruch stoppt verwaltete Prozesse. |

## Beta 10 · Einrichtung, Bedienung und Zusammenarbeit

Vorhandene Ansichten in ui/ erweitern. Für Zustände shared/api.ts, shared/chat.ts, shared/tasks.ts, shared/graph.ts und shared/memory.ts beachten.

| Kennung und Stand | Ziel | Umsetzung und wichtige Grenzen | Abnahme |
|---|---|---|---|
| L01 · offen · P1 | Erststart und Vorlagen | Assistent für Workspace, Organisation, Projektordner, Anbieter, Rollen und Rechte. Leer, Softwareunternehmen, Startup, Forschung, Assistenz, Projektmanagement und eigene Vorlage anbieten. | Überspringen und später fortsetzen. Start offline möglich. Bestehende Profile werden nicht überschrieben. |
| L02 · offen · P1 | Profilfelder und Wechsel | Avatar, Farbe, Fähigkeiten, Arbeitsbereich, Werkzeugliste, Kommunikationspartner, Priorität und Ressourcen ergänzen. Positionswissen von Personen trennen. | Wechsel der Besetzung erhält alte Absender. Aufgaben, Beziehungen und Freigaben nachvollziehbar zuordnen. Mehrfachbesetzung testen. |
| L03 · offen · P1 | Arbeitsoberfläche | Tabs und geteilte, verschiebbare Panels ergänzen. Rechts Chat und Entscheidungen, unten Terminal, Fehler, Prozesse und Ereignisse. Statusleiste mit Projekt und Stopp. | Zwei Agenten und Chat gleichzeitig sichtbar. Layout nach Neustart, kleines Fenster, Dark/Light und Tastaturbedienung prüfen. |
| L04 · offen · P1 | Chat und Empfänger | Projekt- und Abteilungsräume, gezielte Rundnachrichten, persönliche Seitenleiste und Orchestrator ergänzen. Adressaten vor Versand auflösen und begrenzen. | Gesperrte Agenten erhalten nichts. Keine doppelte Zustellung bei überlappenden Gruppen. |
| L05 · offen · P1 | Nachrichtenfunktionen | Sicheres Markdown, Codeblöcke, Anhänge, Bilder und Drag-and-drop nach Anbieterfähigkeit. Reaktionen, Anheften, Versionierung, Suche, Streaming, Wiederholung und Verzweigungen prüfen und ergänzen. | Kein aktives HTML. Anhang nur nach Freigabe. Alte Nachrichten bleiben nachvollziehbar. |
| L06 · offen · P1 | Chatsteuerung | Team, Debatte, Review, Status, Zusammenfassung, Pause, Fortsetzen, Stopp, Freigabe und Ablehnung als klar erkannte Benutzerbefehle abbilden. | Modelltexte und Zitate lösen keine Befehle aus. Freigaben sind an Auftrag und Version gebunden. |
| L07 · offen · P1 | Terminal | Projektverzeichnis bewusst wählen, WSL und installierte Shells prüfen, Teilung horizontal und vertikal, Suche, Schriftgröße, Vollbild und Sitzungsübersicht ergänzen. | Resize, Abbruch, Zwischenablage und Neustart prüfen. Benutzer- und Agenteneingaben bleiben getrennt. Keine automatische Eingabe in Freebuff. |
| L08 · offen · P1 | Graph und Replay | Die sieben Ansichten, Filter, Nachbarschaft und Bildexport erhalten. Projekt- und Werkzeugereignisse, gerichtete Aktivität, Detailnavigation, Mehrfachauswahl und synchrones Chat-Replay prüfen und ergänzen. | Nur reale Ereignisse. Replay löst weder Versand noch Modell-, Datei- oder Terminalaktionen aus. |
| L09 · offen · P1 | Gedächtnis | Bestehende Bereiche, Tags, Links, Versionen und Löschung erhalten. Projektbindung, freigegebene Kurzfassungen und Suche über berechtigte Bereiche ausbauen. Lokale Embeddings optional. | Entzogene Rechte gelten auch für Suche, Graph, Vorschau und Export. Kein Wissensverlust durch Modellwechsel. |
| L10 · offen · P1 | Dashboard | K02 nutzen. Letzte Änderungen, tatsächliche Prozesse, Gesamtverbrauch, Zeitraum und Projektfilter ergänzen. Fehlende Messwerte sichtbar lassen. | Werte über mehrere Läufe mit der Ereignisliste abgleichen. Bereits vorhandene Chatvorschau beibehalten. |
| L11 · offen · P1 | Bedienkomfort | Zentrale Einstellungen, globale Suche, Hinweise und Tastenkürzel. Fokus, Kontraste, Skalierung und reduzierte Bewegung prüfen. Eigenes App-Icon mit geklärten Rechten einsetzen. | Suche zeigt nur zugängliche Treffer. Windows und macOS ohne Maus bedienbar. |
| L12 · offen · P1 | Historie und Export | Aufgaben, Rückfragen, Datei-, Git- und Werkzeugereignisse in der Timeline verbinden. Bereinigte Markdown-, JSON-, CSV- und HTML-Ausgabe anbieten. Terminalmitschnitt nur bewusst und begrenzt. | Keine Zugangsdaten, versteckten Gedankengänge oder ungewollten Rohdaten. CSV-Formeln und aktives HTML neutralisieren. |

## Beta 11 · Schutz und Belastbarkeit

Diese Punkte bei Bedarf vorziehen. Rechte und Wiederherstellung vor dem jeweiligen riskanten Ausbau umsetzen. Ausgangspunkte sind SECURITY.md, core/main.ts, core/preload.ts, core/projects.ts, core/runner.ts und core/history.ts.

| Kennung und Stand | Ziel | Umsetzung und wichtige Grenzen | Abnahme |
|---|---|---|---|
| M01 · fertig · P0 | Zentrale Rechteprüfung | Dateien lesen, anlegen, bearbeiten, löschen, Terminal, Prozesse, Netzwerk, Git, Installation, Kontakt, Delegation, Wissen und bezahlte Modelle einzeln prüfen. Pro Rolle und Projekt erlauben, nachfragen oder verbieten. Standard minimal. | Eine verweigerte Aktion bleibt auch über direkten IPC-Aufruf gesperrt. Kein Agent erweitert eigene Rechte. Alte Profile erhalten keine neuen Freigaben. |
| M02 · fertig · P0 | Datei- und Prozessgrenzen | Projektidentität vor jeder Operation prüfen. Links, Umleitungen, Verzeichniswechsel während eines Zugriffs, Geräte, sensible Namen und besondere Dateirechte auf beiden Plattformen prüfen. Befehle nur über definierte Operationen. | Kein Zugriff außerhalb der Freigabe. Unsichere Fälle blockieren. Bestehende Benutzer-Shell bleibt getrennt. |
| M03 · offen · P0 | Backup und Migration | Konsistente, versionierte Sicherung mit Integritätsprüfung und Wiederherstellung in separatem Verzeichnis. Projektdateien und App-Daten getrennt behandeln. Migrationen transaktional ausführen. | Kopie eines Altprofils erfolgreich aktualisieren und zurückspielen. Defekte Sicherung lässt das aktive Profil unberührt. |
| M04 · offen · P0 | Geheimnisse und Datenschutz | Systemspeicher für API-Schlüssel, nur Referenzen in SQLite. Lokale Historie, Aufbewahrung, Verschlüsselung, Löschung und Exportregeln festlegen. Protokolle minimieren. | Kein Schlüssel in Git, Export, Fehlermeldungen oder Renderer. Gesperrter Schlüsselspeicher verhindert Start des betroffenen Adapters. |
| M05 · offen · P0 | Globaler Notstopp | Alle verwalteten Prozesse, Warteschlangen, gestarteten Werkzeuge und Hintergrundaufträge zentral erfassen. Abbruch und Prozesse nach Neustart prüfen. Benutzerterminals getrennt kennzeichnen. | Kein weiterer Auftrag startet nach Stopp. Offene Arbeit bleibt sichtbar. Keine fremden Prozesse beenden. |
| M06 · offen · P0 | Manipulierte Inhalte | Nachrichten, Modellantworten, Dateien, Importdaten und Werkzeugausgaben als unzuverlässige Daten behandeln. Größen, Typen, Empfänger und Version vor Nebenwirkungen prüfen. | Falsche IDs, HTML, ungeplante Pfade und eingebettete Anweisungen erzeugen weder Zugriff noch Zustimmung. |
| M07 · offen · P1 | Warteschlange und Wiederaufnahme | Gemeinsame Grenzen für Runden, Aufrufe, Dauer, Tokens, Geld und Parallelität. Eindeutige Auftrags-IDs, kontrollierte Wiederholung, Speicherpunkte und Zyklenerkennung über Chat und Board hinweg. | Neustart mitten im Auftrag, Wiederholung, gegenseitige Blockade und doppelte Zustellung prüfen. Unklarer Verbrauch führt bei gesetztem Limit zur Pause. |
| M08 · offen · P1 | Dauerbetrieb | Vorhandenen Lasttest um große Projektordner, lange Chats, große Graphen, viele Notizen und wiederholte Verbindungsabbrüche erweitern. Speicher und Reaktionszeiten messen. | Messwerte mit Ausgangsstand vergleichen. Keine hängenden Prozesse, blockierte Oberfläche oder verlorenen Datensätze. |

## Orchestrierung aus dem ursprünglichen Zielbild

Diese Aufgaben ergänzen Betas 9 bis 11. Basis sind core/harness.ts, core/chat.ts, core/bus.ts, core/runner.ts, shared/plan.ts und ui/board.tsx. Zuerst M01, M05, M07 und K02 sicherstellen.

| Kennung und Stand | Ziel | Umsetzung und wichtige Grenzen | Abnahme |
|---|---|---|---|
| O01 · offen · P1 | Auftrag in Plan zerlegen | Aus einem Ziel einen bearbeitbaren Projekt- und Aufgabenentwurf mit Rollen, Kriterien, Abhängigkeiten und Aufwand bilden. Erstellung und Delegation nur mit Recht und bestätigter Vorschau. | Ein Auftrag ergibt mehrere prüfbare Schritte. Zyklen, fehlende Rollen und unzulässige Übergaben verhindern Start. |
| O02 · offen · P1 | Team und Hierarchie | Vorhandene Direkt- und Review-Modi erhalten. Teamarbeit und Delegation entlang erlaubter Organisationsbeziehungen ergänzen. Gemeinsamen Abschlussbericht erzeugen. | Zuständigkeit und Herkunft pro Beitrag sichtbar. Rollenwechsel oder Abbruch erzeugt keine Doppelarbeit. |
| O03 · offen · P1 | Debatte und Roundtable | Unabhängige Erstbeiträge, begrenzte Diskussionsrunden, Moderator und dokumentierte Gegenpositionen umsetzen. Allgemeine Abstimmungen von Beta-6-Modellentscheidungen trennen. | Uneinigkeit bleibt sichtbar. Runde endet am Limit. Der Benutzer kann eingreifen. |
| O04 · offen · P1 | Begrenzte Autonomie | Nur freigegebene Ziele, Werkzeuge, Empfänger und Budgets verwenden. Bei Konflikten, neuen Risiken oder fehlender Entscheidung anhalten. Ergebnisse gegen Kriterien prüfen. | Kein selbstständiger Wechsel zu kostenpflichtigen Diensten. Abschluss erst nach erforderlicher Prüfung und Freigabe. |
| O05 · offen · P1 | Durchgängiger Praxistest | Beispiel aus PROJECT_SPEC.md §17 mit künstlichem Auftrag nachstellen. Planung, Recherche, Kosten, Umsetzung, Gegenprüfung, Überarbeitung und Zusammenfassung verbinden. | Bericht nennt Alternativen, Risiken, offene Fragen und nächste Schritte. Eingriff, Pause und Stopp während des Ablaufs nachweisen. |

## Beta 12 · Freigabe für Version 1.0

BETA.md, PROJECT_SPEC.md §19, electron-builder.yml und .github/workflows/packages.yml. Eine interne Beta ersetzt keine öffentliche Freigabe.

| Kennung und Stand | Ziel | Umsetzung und wichtige Grenzen | Abnahme |
|---|---|---|---|
| N01 · offen · P0 | Freigabematrix | Alle 15 Kriterien aus §19 je Zielplattform mit Test, Commit, Datum und Ergebnis verknüpfen. A01 bis A05 und O05 auswerten. Fehlende Nachweise ausdrücklich markieren. | Keine ungeklärten Datenverlust-, Rechte- oder Kostenfehler. Freigabeentscheidung durch die Verantwortlichen. |
| N02 · offen · P0 | Installation und Updates prüfen | Frische Systeme mit und ohne installierte Anbieter, Upgrade vom Vorgänger, Profilwechsel, Neustart, Deinstallation und Wiederherstellung testen. | Installiertes Programm startet offline. Nutzerdateien und Testprofil bleiben beim vorgesehenen Upgrade erhalten. |
| N03 · offen · P0 | Signierung · Mensch | Windows-Signatur und Apple-Signierung einschließlich Notarisierung mit autorisierten Identitäten einrichten. Geheimnisse getrennt und geschützt verwalten. | Signaturen der endgültigen Pakete auf sauberen Systemen prüfen. Schutzfunktionen nicht abschalten. |
| N04 · offen · P1 | Dauerhafte Releases · Mensch | Getesteten Commit taggen und signierte Pakete, Prüfsummen, Versionshinweise und bekannte Grenzen nach Freigabe als Release bereitstellen. | Drei Downloads aus demselben Stand nachweisbar. Keine abgelaufenen CI-Artefakte als dauerhafte Quelle. |
| N05 · offen · P2 | Automatische Updates | Getrennte Beta- und stabile Kanäle, Signaturprüfung, bewusste Installation, Datensicherung und Rückweg vorsehen. | Ungültige, ältere oder beschädigte Pakete werden abgelehnt. Abbruch erhält die funktionsfähige Installation. |
| N06 · offen · P1 | Benutzerhandbuch und Übergabe | Installation, Rechte, Anbieter, Kosten, Projektablauf, Fehlerhilfe, Backup, Datenschutz und Zusammenarbeit für beide Systeme dokumentieren. Historische Einschränkungen in der Doku als solche markieren. | Beide Entwickler können mit der Anleitung einen neuen Testworkspace einrichten und ein Ergebnis reproduzieren. |

## Kurzer Abschluss je Sitzung

```text
Kennung und Status
Geändert und geprüft
Offene Grenze oder Blocker
Commit und bestätigter GitHub-Stand
Nächste Kennung oder konkreter Restschritt
```

Diese Liste dokumentiert den bekannten Stand, einschließlich vorgeschlagener Erweiterungen. Vor Arbeit an einer Kennung den aktuellen Code abgleichen. Bereits nachgewiesene Funktionen nur bei einer konkreten Lücke ändern.
