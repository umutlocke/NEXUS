# Entwicklungsplan

## Obsidian als Projektgedächtnis

Der Export der Projektdokumente und die Notizauswahl für lokale Modelle sind umgesetzt (OB01). Unter Windows aktualisiert sich der Vault automatisch, auf Wunsch mit einem privaten Chatarchiv (Teil von OB02). Geplant sind gemeinsame Protokolle, lokale semantische Suche, kontrollierter Lese- und Schreibzugriff, Verknüpfungen, Synchronisierung sowie Schutz und Wiederherstellung (OB03 bis OB09). Kriterien und Voraussetzungen stehen in der [Aufgabenliste](../ki-agenten/FREEBUFF.md#obsidian-als-projektgedächtnis).

## Parallele Entwicklung ab 29.12.2026

Die zweite Gesamtintegration übernimmt die Arbeiten in Etappen. OpenAI API (K03), Anthropic API (K04) und kompatible APIs (K05) sind übernommen. Chatarchiv, Warteschlange (M07), Einrichtung (L01), Worktrees (J09), Projektmanifest (J10), Arbeitsoberfläche (L03) und Bedienkomfort (L11) sind übernommen. Ebenso weitere Anbieter und freie Prüferwahl (K06, K07), Modellwahl mit Ausfallprofil (K08, K09), lokale Modelle mit getrennten Zeitlimits, die Langzeitstabilität (M08), die Darstellung von Nachrichten (L05a), das geprüfte Beta-Upgrade, die Nachrichtenverwaltung (L05b), Skills mit Austausch und Sicherung (K10, K11, J11), das Projektgedächtnis (OB03), die Terminalverwaltung (L07a), die Fehlerbehandlung lokaler Modelle, die Prozesssicherheit (M05b), die Startseite mit vorbereitetem Windows-Update (N03 bis N05) und der Werkzeugkern (K12a). Über Signierdienst und Apple-Zugang entscheidet der Projektinhaber. Als Nächstes folgen Projekteditor und Diff (J13 bis J15). Der Stand steht im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md). Zuständigkeiten stehen in der [Koordination](../ki-agenten/KOORDINATION.md).

## Offene Leistungsoptimierung · D4 lange Kartenverläufe

Der Nutzer hat D4 am 30.12.2026 zurückgestellt. NEXUS speichert bei jeder Änderung einer Aufgabe die ganze Karte samt Verlauf. Das dauert mit 250 Beiträgen rund 6 ms und mit 1.000 Beiträgen (3,9 MiB) 23 bis 27 ms. Übliche Karten sind nicht betroffen.

- **Ziel:** Der Verlauf liegt in einer eigenen Tabelle. Die Speicherzeit hängt nicht mehr von seiner Länge ab.
- **Voraussetzung:** Freigabe für eine Migration. Die Schemanummer vergibt die Integration.
- **Betroffen:** Aufgaben, Graph, Ergebnissuche und Board, dazu Sicherung und Wiederherstellung.
- **Wieder aufnehmen,** sobald Karten mit mehreren Hundert Beiträgen vorkommen.

D4 gehört zu M08. Messwerte stehen im [Stabilitätsbericht](../reviews/M08-STABILITAET.md#auffälligkeiten).

## K15a · Modellwechsel im bestehenden Profil

Ab 8387ac6 zeigt der Editor Empfänger und Verfügbarkeit, verlangt Bestätigung und bietet eine Rücknahme des letzten Wechsels im selben Verwaltungsfenster. Profil-ID und Aufgabenzuordnung bleiben erhalten. Folgefragen mit geänderter Modellkennung werden auch im Hauptprozess gesperrt. Build, 313 Tests, capabilities-ui und profiles-ui bestanden. Keine Modellaufträge. Dauerhafte Wechselhistorie, Kontowechsel und umfassende Freigaben für Wissen und Chats folgen nach K07 und L02.

## K13a · Modellbewertung im Leitstand

Ab ae4d7b3 zeigt der Leitstand je Kennung, Quelle und Zeitraum die Fallzahlen, Laufzeiten, Fehler und Abbrüche sowie getrennte manuelle Tests, Korrekturen und Urteile. Schema 2 mit lokaler Sicherung vor Upgrade. Build und 312 Tests bestanden. usage-ui nach Präzisierung der Überschrift bestanden. Ohne Live-Aufträge. Offen bleiben bestätigte Modellversionen bei Aliasen und belastbare Vergleichsschwellen. Kein Ranking oder automatisches Routing.

## K06a · Erweiterbare Verbindungsprüfung

Ab 474c7d2 prüft NEXUS registrierte Anbieter mit isolierten Fehlern und Zeitlimit. Verbindungen bietet eine freiwillige npm-Prüfung für Gemini. Build, 311 Tests und capabilities-ui bestanden. Keine Modellaufrufe. Gemini bleibt bis zur Prüfung der Werkzeug- und Kontogrenzen deaktiviert. OpenRouter nach M04/K05 prüfen. Details in SECURITY.md.

## Geplante Erweiterungen der Modellwahl

Die folgenden drei Funktionen sind geplant. Die Kennungen und Abnahmekriterien stehen in der [Arbeitsliste](../ki-agenten/FREEBUFF.md#modellbewertung-budget-und-profilwechsel).

| Kennung | Ziel | Voraussetzungen und Grenzen |
|---|---|---|
| K13 · Leistungsbewertung | Je Modellversion und Aufgabenart bestandene Tests, manuelle Bewertungen, Korrekturen und Laufzeiten getrennt auswerten. | Nach K01 und K02. Stichprobengröße und Zeitraum zeigen. Zu wenig Daten kennzeichnen. Bewertung erst nach Zustimmung für K08 verwenden. |
| K14 · KI-Kostenmanager | Monatsbudgets für Person, Team und Projekt mit Warnungen, Freigabe und Kostenübersicht. | Nach K02 und M07. Abo-Limits, API-Kosten und lokale Aufrufe getrennt führen. Vor dem Start Budget reservieren. Unbekannte Kosten bei aktivem Geldlimit pausieren. |
| K15 · Modellwechsel bei gleichbleibender Rolle | Ein anderes Modell für ein bestehendes Profil wählen. Position, Aufgaben und freigegebenes Wissen bleiben zugeordnet. | Nach K01, K07 und L02. Neuen Empfänger, Fähigkeiten und Datenfreigaben prüfen. Alte Nachrichten behalten ihren ursprünglichen Absender. Wechsel protokollieren und zurücknehmen können. |

K01 ist für die vier vorhandenen Adapter umgesetzt. Unter Verbindungen sind Details abrufbar. Die automatische Auswahl berücksichtigt verfügbare Modelle, Denkstufen und Kostenmeldungen. K02a protokolliert jeden gestarteten Adapterversuch lokal. K02b prüft Grenzen je Auftrag, Projekt und Zeitfenster vor jedem Start. K02c ergänzt Anzeige und Einstellungen im Leitstand. K02 ist für das lokale Desktopprofil abgeschlossen. K03 setzt zusätzlich M04 für die Schlüsselverwaltung voraus. Für den Teamserver folgt T4c, sobald ein Host verfügbar ist.

Die Windows-Erkennung der Codex-CLI wurde am installierten Paket beim Start und nach erneutem Verbindungscheck geprüft. Der Test mit zwei gleichzeitig vorhandenen Versionspfaden ist automatisiert. Die Live-Modellabnahme A02 bleibt separat.

J07 ergänzt den Git-Reiter um die Bestätigung von Ziel, Branch und ausgehenden Commits vor dem Push. Push läuft ohne Zwang, ein neuer Branch erhält einen Upstream, und bei abgewiesenem Push bleibt der lokale Commit erhalten. Als Nächstes folgt J08 (Konflikte). R7 bleibt bis zur macOS-Wiederholungsprüfung teilweise.

T4b bereitet ein eigenständiges Serverpaket für Ubuntu x64 mit HTTPS und täglicher Sicherung vor. Die nächste Abnahme T4c setzt einen tatsächlich bereitgestellten Host und eine passende Domain voraus. Bis dahin bleibt der öffentliche Betrieb aus.

T4a ergänzt Sicherung, Wiederherstellung und Schlüsselwechsel des Teamservers. T4b bündelt den separaten Dienst für einen Server. Der lokale Profilumzug M03 bleibt getrennt und ist unter Windows umgesetzt.

T2 liefert einen separat betreibbaren Teamserver und einen gemeinsamen Textbereich. Für den Betrieb über das Internet sind Host, HTTPS-Endpunkt und ein Abnahmetest zwischen zwei Geräten offen. Weitere Schritte sind die Übernahme gemeinsamer Agentenvorlagen und die Zusammenarbeit an Dokumenten.

## Funktionskatalog und gemeinsames Arbeiten

T3 ergänzt den Austausch im Team und die geprüfte Übernahme lokaler Agentenvorlagen. Vor der Abnahme auf zwei Geräten denselben Server- und Desktopstand verwenden.

T1 erweitert die lokalen Chats und die Ergebnisbibliothek. T2 priorisiert einen getrennten Teamarbeitsbereich für zwei Personen mit vorbereiteter Cloud-Synchronisierung. Weitere Module sind über ihre Katalog-IDs in der [gemeinsamen Arbeitsliste](../ki-agenten/FREEBUFF.md) erfasst. Der Git-Ausbau wird mit J08 fortgesetzt.

## Ergänzung zur internen Beta 7

[Workbench Phase 1](../entwicklung/WORKBENCH.md) ergänzt Leitstand, Listenansicht, lokale Ergebnisbibliothek und [Speicheroptimierungen](../entwicklung/RAM.md). Die Versionsnummer bleibt bei 0.9.0-beta.7. Die Git-Abnahme auf dem Mac (R7) bleibt ein eigenständiger Schritt.

## Beta 8 · Git und Zusammenarbeit

J01 liest den lokalen Git-Status registrierter Projekte im Hauptprozess. J02 zeigt im Projektfenster Branch, Änderungen nach Index, Arbeitsbaum und neuen Dateien sowie den Diff. M01 und M02 sichern Rechte sowie Datei- und Prozessgrenzen (15 Einzelrechte je Rolle und Projekt, Standard verboten). J03 klont HTTPS-, SSH- und lokale Quellen ohne Zugangsdaten in leere Zielordner, lädt keine Submodule und bricht laufende Klone ab. J04 merkt einzelne Pfade vor, vergleicht den Index, meldet fremde und sensible Einträge und committet nur die bestätigte Liste; Hooks bleiben aus. J05 zeigt lokale Branches, legt sie an und wechselt nur bei sauberem Stand ohne versteckte Ablage. J06 zeigt Remote, Upstream und Abweichung vor jedem Abruf, holt den Remote-Stand und erlaubt nur sauberen Fast-forward ohne Zusammenführung; Divergenz stoppt ohne Verlust. J07 bestätigt Ziel, Branch und ausgehende Commits, pusht ohne Zwang, richtet für neue Branches einen Upstream ein, vergleicht die Remote-Commit-ID und behält bei Abweisung den lokalen Commit. 345 Tests in 44 Dateien sichern den Stand. Als Nächstes folgt J08.

## Übergabe nach Beta 7

[Arbeitsliste mit Prioritäten und Abnahme](../ki-agenten/FREEBUFF.md) · [Koordination der Agenten](../ki-agenten/KOORDINATION.md). Die Kennungen beschreiben geplante Arbeit. J01 bis J07 sind umgesetzt, der aktuelle Stand steht in der Arbeitsliste.

## Beta I4 · Geprüfte Beta 7 und Anleitung für beide Rechner verlinken

Die automatisierte Abnahme von Beta 7 ist abgeschlossen. Lokale Ordner sind über das gemeinsame App-Profil zugänglich. Vor einem Ausbau der Zusammenarbeit mit Git sind die persönlichen Tests auf beiden Rechnern sinnvoll. Echte Agentenvorschläge bleiben separat zu prüfen.

## Beta I3b · Agentenentwürfe im Editor prüfen und verwerfen

I1 bis I3b sind mit Testdaten geprüft. I4 prüft den Paketbau und Umstieg von Beta 6. Offene Punkte bleiben persönliche Tests und echte Modellantworten.

## Beta I1 · Lokale Projektordner und begrenzten Dateizugriff einführen

Beta 7 umfasst I1 Projektverweise und Zugriff, I2 Explorer und Editor mit Vergleich und Rücknahme, I3 Vorschläge einzelner Agenten mit Freigabe und I4 Paketprüfung. Git-Integration bleibt separat.

## Beta H4 · Geprüfte Beta 6 für Windows und macOS verlinken

Die automatisierte Paketabnahme von Beta 6 ist abgeschlossen. Offen bleiben die persönliche Prüfung beider Rechner und echte Modellantworten mit separat freigegebenem Kontingent. Die Abstimmung ist optional und auf einen vorgeplanten Wechsel je Arbeitsschritt begrenzt.

## Beta H3 · Abstimmung im Board auswählen und Empfänger prüfen

H1 bis H3 sind im Entwicklungsstand umgesetzt und mit Testadaptern geprüft. Nächster Schritt ist der Pakettest einschließlich des Profilwechsels von Beta 5.

## Beta H1 · Abstimmung und Ersatzmodell im Plan festlegen

Beta 6 vertieft die Modellwahl im Board. H1 plant die zulässigen Empfänger. H2 ergänzt die Abstimmung mit Limits und Wiederaufnahme. H3 ergänzt Bedienung und Vorschau. H4 prüft Pakete und Profilwechsel. Die persönliche Abnahme bleibt separat.

## Beta G4 · Geprüfte Pakete und Umstieg für Beta 5 dokumentieren

Die automatisierte Paketabnahme von Beta 5 ist abgeschlossen. Offen bleiben die persönliche Prüfung auf beiden Rechnern, echte lokale Inferenz und bei Bedarf separat freigegebene Online-Tests. Die aktuelle Automatik wählt pro Board-Schritt und erlaubt eine Erhöhung im selben Profil. Freie Modellverhandlungen sind nicht Bestandteil dieser Beta.

## Beta G3 · Modellpool und lokale Berechnung im Board anbieten

G3 ist lokal geprüft. G4 prüft den Umstieg von Beta 4 und die Pakete. Die Regelwahl gilt für Board-Aufgaben. Im Direktchat bleibt die explizite Modellwahl erhalten.

## Beta G2 · Ollama und LM Studio in Profile und Aufträge einbinden

G2 unterstützt lokale Ollama-GGUF-Modelle und geladene LM-Studio-Instanzen über die OpenAI-kompatible Schnittstelle. Beliebige externe Endpunkte bleiben offen. G3 ergänzt Modellwahl pro Board-Schritt.

## Beta G1 · Skills in Auftrag, Board und Übergabe verwenden

G1 im Entwicklungsstand geprüft. G2 erweitert die Anbieter und die lokale Modellerkennung.

## Beta G2a · Freebuff-Übergabe im Chat mit Vorschau und Rückgabe anbieten

G2a ist im Entwicklungsstand unter Windows geprüft. G1, zusätzliche Anbieter, Modellwahl und die Beta-5-Paketprüfung bleiben offen. Freebuff bleibt außerhalb der automatischen Modellwahl.

## Beta G · Manuelle Freebuff-Übergabe für Beta 5

G2a ergänzt die manuelle Übergabe an Freebuff mit Textvorschau und Rückgabe in den ursprünglichen Chat. Die automatische Modellwahl in G3 berücksichtigt Freebuff nicht.

## Beta G · Planung für Beta 5

[Beta 5](../beta/BETA5.md) ist für die nächste Umsetzung vorgemerkt. G1 führt gemeinsame Skills ein. G2 erweitert die Anbieter und Modelle, zunächst um Ollama. G3 wählt Modell und Denkstufe pro Arbeitsschritt und berücksichtigt Vorschläge der Agenten. G4 prüft den Umstieg und die Pakete.

## Beta F3 · Interne Beta 0.9.0-beta.4

Die technische Abnahme von Beta 4 ist abgeschlossen. Offen bleiben die beiden unabhängigen Praxisberichte, die Live-Abnahme unter macOS und die Signierung für die Verteilung einschließlich Apple-Notarisierung. Bei neuen Fehlerberichten zuerst reproduzierbare Probleme prüfen.

## Beta F2 · Aktuelle Chats und Graphvorschau

F2 ist lokal geprüft. F3 liefert Beta 4 mit dem erweiterten Desktop-Test für alle drei Paketvarianten und prüft das Windows-Profil aus Beta 3.

## Beta F1 · Dashboard und Aufgabenwechsel

F1 ist unter Windows geprüft. F2 ergänzt die aktuelle Kommunikation und den Sprung zum Chat und zum vollständigen Graphen.

## Beta F1 · Datenbasis für das Dashboard

Ausgangspunkt 1b695a1. Keine offenen Issues oder Pull Requests und weiterhin keine Praxisberichte im Repository. Beta 4 ergänzt Abschnitt 16 der Spezifikation. F1 zeigt Aufgaben, Entscheidungen, Team und Verbrauch, F2 die Chataktivität und eine kompakte Graphvorschau. F3 prüft Paketbau und Umstieg von Beta 3.

## Beta E3 · Interne Beta 0.9.0-beta.3

Die technische Paketprüfung für Beta 3 ist abgeschlossen. Offen bleiben die beiden unabhängigen Praxisberichte, die Live-Abnahme unter macOS und die Signierung für die Verteilung einschließlich Apple-Notarisierung. Die nächste Auswertung sollte zuerst reproduzierbare Fehler aus den beiden Tests behandeln.

## Beta E2 · Positionen und Rechte vor der Aktivierung prüfen

E2 ist unter Windows geprüft. E3 baut Beta 3 und prüft den Profilaustausch in den Paketen sowie das Upgrade von Beta 2.

## Beta E1 · Agentenprofile austauschen

E1 ist unter Windows mit zwei Testprofilen abgenommen. E2 ergänzt Positionsvorlagen und die Prüfung der lokalen Rechte vor dem Aktivieren.

## Beta E1 · Zwischenstand zum Profilaustausch

Ausgangspunkt 46e1b70. Die Issue-Liste war leer, im Repository lagen nur künstliche Testberichte. Für die gemeinsame Nutzung ergänzen wir zwei offene Punkte aus Abschnitt 4 der Spezifikation. E1 führt den Austausch von Agentenprofilen ein, E2 die bearbeitbaren Positionsvorlagen. E3 prüft die Programme und den Wechsel auf Beta 3. Die beiden persönlichen Testberichte bleiben offen.

## Beta D3 · Interne Beta 0.9.0-beta.2

Die zweite interne Beta ist technisch geprüft. Für den nächsten Schritt werden die beiden unabhängigen Praxisberichte oder konkrete Fehlermeldungen benötigt. Die Tests dieser Phase verwenden künstliche Daten. Ausstehend sind auch die Live-Abnahme unter macOS sowie Signierung für die Verteilung und Apple-Notarisierung.

## Beta D2 · Prüfplan und lokale Fehlerentwürfe

D2 ist lokal geprüft. D3 prüft den Wechsel von Beta 1 auf Beta 2 und den Vergleich innerhalb der Pakete.

## Beta D1 · Berichte auf zwei Rechnern vergleichen

D1 ist technisch geprüft. D2 ergänzt die nächsten Prüfschritte und lokale Entwürfe für einzelne Fehlermeldungen. Die manuelle Gegenprobe durch beide Tester bleibt ausstehend.

## Beta D1 · Zwischenstand zum Berichtsvergleich

Ausgangspunkt c5e70d2. Bei der Bestandsaufnahme lagen keine Issues oder ausgefüllten Testberichte im Repository vor. Beta D1 ergänzt den Vergleich der beiden manuellen Testlisten. D2 bereitet die Gegenprobe und Fehlerberichte vor. D3 prüft den Versionswechsel und die Pakete der zweiten Beta. Die tatsächliche Erprobung auf beiden Rechnern bleibt offen.

## Beta C · Interne Beta 0.9.0-beta.1

Die automatische Beta-Prüfung ist abgeschlossen. Die manuelle Erprobung auf den beiden Rechnern steht aus. Danach anhand beider Berichte Fehler priorisieren und nach einer Korrektur gezielt erneut testen. Zusätzlich ausstehend sind die Live-Abnahme auf macOS, vertrauenswürdige Signaturen und Apple-Notarisierung.

## Beta B · Lokale Testliste für zwei Rechner

Die Testliste, Berichtsvorschau und GitHub-Vorlage sind verfügbar. Beta C prüft die Liste in den Installationspaketen nach einem Neustart.

## Beta A · Live-Abnahme unter Windows

Windows-Live-Prüfung für Direktauftrag, Review, Stopp und Neustart bestanden. Für die Abnahme fehlen weiterhin der zweite Rechner und echte Anbieter unter macOS.

## Beta A · Windows-Durchlauf und Fehlerbehandlung

A lokal abgeschlossen. Die separate Prüfung mit Modellkontingent bleibt offen. B ergänzt eine lokale Testliste und einen Bericht ohne Gesprächsinhalte.

## Beta A · Zwischenstand zur Abbruchprüfung

Wir prüfen zuerst den Auftragsablauf einschließlich Abbruch und Neustart (A). Als Nächstes folgen die lokale Testliste und ein teilbarer Bericht für beide Tester (B), dann die Installationspakete und Abnahme der Beta (C).

**8c** Die [Paketprüfungen](https://github.com/umutlocke/NEXUS/actions/runs/51851793934) für Windows x64, macOS auf Apple Silicon und macOS auf Intel sind bestanden. Signierung für die Verteilung, Notarisierung und die Live-Abnahme stehen aus.

**8b** Windows-Installer und Paketprüfung erstellen umgesetzt. 8c ergänzt macOS und die Paketprüfung in GitHub Actions.

**8a** Vorschau entkoppeln und Stabilität prüfen umgesetzt. 8b ergänzt das Windows-Paket.

**7c** Freigegebene Quellen für Aufträge auswählen umgesetzt. Phase 8 beginnt mit Stabilitäts-, Integrations- und Lastprüfungen.

**7b** Querverweise, Wissensgraph und JSON-Austausch verbinden umgesetzt. 7c ergänzt explizite Kontextauswahl.

**7a** Lokales Wissen versionieren und durchsuchen umgesetzt. 7b verbindet Wissen, Verweise und Dateiaustausch.

**6d** Zeitleiste und schreibgeschütztes Replay mit Export umgesetzt. Phase 7 ergänzt abgeschirmte Wissensbereiche mit Quellen und Versionierung.

**6c** Sieben Graphansichten und kombinierbare Filter ergänzen umgesetzt. 6d ergänzt Zeitleiste und Replay.

**6b** Interaktives Netzwerk mit WebGL darstellen umgesetzt. 6c ergänzt Filter und Fachansichten.

**6a** Graphdaten aus lokalen Ereignissen ableiten umgesetzt. 6b ergänzt die interaktive Graphansicht.

**5f** Aufgaben pausieren und vom Checkpoint fortsetzen umgesetzt. Phase 6 beginnt mit einer Graphansicht aus gespeicherten Ereignissen.

**5e** Agentenergebnisse freigeben und Rückfragen klären umgesetzt. 5f ergänzt Checkpoints.

**5d** Laufzeit und gemeldeten Verbrauch begrenzen umgesetzt. 5e ergänzt Freigabe und Klärung.

**5c** Voraussetzungen und unabhängiges Review prüfen umgesetzt. 5d ergänzt Laufzeit und Verbrauch.

**5b** Unteraufgaben passenden Profilen zuweisen umgesetzt. 5c ergänzt Abhängigkeiten und Review.

**5a** Lokales Kanban-Board umgesetzt. 5b ergänzt die Delegation.

**4d** Automatische Aufgabenübergabe mit Abbruchgrenzen umgesetzt. Nächster Schritt ist Phase 5 mit Aufgabensteuerung und Checkpoints.

**4c** Erwähnungen, Weitergabe und Threads umgesetzt. 4d ergänzt automatische Übergaben mit festen Grenzen.

**4b** Direkt- und Gruppenchats umgesetzt. 4c ergänzt Erwähnungen und Gesprächsfäden.

**4a** Persistente Nachrichten und Zustellungen umgesetzt. 4b verbindet Direkt- und Gruppenchats mit der Oberfläche.

**Phase 3b · 0.3.1** Modellkennung, Profilkopien, Deaktivierung und Archiv, verschachtelte Organisationseinheiten und drei positionsbezogene Rechte für Textaufträge umgesetzt. Die Windows-Abnahme betrifft den lokalen Ablauf. Die Berechtigungen für künftige Datei-, Git- und Werkzeugaktionen bleiben offen. Der nächste Entwicklungsschritt ist Phase 4a mit persistenten, adressierten Nachrichten und Schutz vor doppelter Zustellung.

**Phase 3a** Positionen, Profile, getrennte Anbieterzuordnung und historische Besetzung umgesetzt. Phase 3b soll Modellwahl, Deaktivierung und Archivierung ergänzen. Die Rechteverwaltung bleibt ein eigener Abnahmepunkt.

**Phase 2b.3** Fortsetzung ausgewählter Nachrichten und Rücksprung zum Ursprung unter Windows abgenommen. Nächster Schritt ist Phase 3a mit frei benennbaren Positionen und Agentenprofilen.

**Phase 2b.2** Live-Vorschau mit erneutem Windows-Review abgenommen. Die Fortsetzung früherer Gespräche und weitere Terminalfunktionen bleiben offen.

**Phase 2b.1** Lokale Terminal-Tabs und PowerShell-Abnahme unter Windows abgeschlossen. Streaming und Sitzungsfortsetzung sind getrennte Arbeitsschritte.

**Stand 25.12.2026** Der erste Windows-Review mit echten Anbietern und anschließendem Neustart ist bestanden. Der Live-Abbruch und die Abnahme unter macOS sind noch offen.

| Phase | Ergebnis und Abnahmekriterium                                                                      |
| ----- | -------------------------------------------------------------------------------------------------- |
| 0     | Spezifikation sichern, Risiken und CLI-Verträge dokumentieren                                      |
| 1     | Desktop startet lokal, Historie übersteht Neustart                                                 |
| 2a    | Direkter Textauftrag und automatisches Review mit realen CLI-Prozessen, Stopp und Fehlerbehandlung |
| 2b    | Streaming, Sitzungsverwaltung, getrennte Benutzerterminals mit PTY                                 |
| 3     | Positionen und Agenten unabhängig verwalten, Rechte durchsetzen und Besetzung wechseln             |
| 4     | Persistente Nachrichtenwarteschlange, Threads und Gruppenchat mit Deduplizierung                   |
| 5     | Kontrollierte Delegation, Freigaben, Budgets, Pause und Checkpoints                                |
| 6     | Graph aus tatsächlichen Ereignissen, Filter und nebenwirkungsfreies Replay                         |
| 7     | Abgeschirmte Wissensbereiche, Suche, Quellen und Versionierung                                     |
| 8     | Fehlertests, Lasttests, Windows- und macOS-Pakete und Installationsprüfung                         |

Für die Produktfreigabe gilt Abschnitt 19 der [Spezifikation](PROJECT_SPEC.md). Als Nächstes auf beiden Plattformen Direktauftrag, Review, Abbruch und Neustart mit echten Anbietern prüfen. Dabei nur für den Test freigegebene Inhalte verwenden und keine privaten Ausgaben im Repository speichern.
