# PROJECT NEXUS – Multi-Agent Operating Workspace

## 1. Projektziel

Entwickle eine vollständig funktionsfähige, modulare und plattformübergreifende Desktop-Anwendung namens NEXUS.

NEXUS ist eine lokale Arbeitsumgebung, in der mehrere KI-Agenten miteinander und mit dem Benutzer kommunizieren, Aufgaben bearbeiten, Entscheidungen treffen, Ergebnisse überprüfen und langfristig gemeinsam an Projekten arbeiten können.

Die Anwendung soll folgende Konzepte miteinander verbinden:

- Obsidian Graph View
- Multi-Agent Harness Engineering
- Discord-artige Kommunikation
- VS-Code-artige Entwicklungsumgebung
- Integriertes Terminal
- Projektmanagement
- Unternehmensorganisation
- Persistentes Wissensmanagement
- Human-in-the-Loop

Der Benutzer ist die höchste Entscheidungsinstanz und besitzt jederzeit die vollständige Kontrolle.

Die Anwendung muss unter Windows und macOS funktionieren.

---

## 2. Grundlegende Architektur

Verwende bevorzugt folgenden Technologie-Stack:

Frontend:
- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- Zustand
- Lucide Icons
- Motion

Desktop:
- Electron
- Electron Builder

Backend:
- Node.js
- TypeScript
- SQLite
- Drizzle ORM
- Zod
- Electron IPC

Visualisierung:
- Sigma.js
- Graphology
- ForceAtlas2
- WebGL

Terminal:
- xterm.js
- node-pty

Testing:
- Vitest
- Playwright

Die Architektur muss modular, erweiterbar und unabhängig von einzelnen KI-Anbietern sein.

Verwende eine klare Trennung zwischen Benutzeroberfläche, Agentenverwaltung, Kommunikation, Modellanbindung, Datenspeicherung und Ausführungsumgebung.

Alle wichtigen Funktionen müssen lokal ausführbar sein.

Eine Cloud-Infrastruktur darf keine Voraussetzung für den Betrieb der Anwendung sein. Externe KI-Anbieter benötigen weiterhin eine Internetverbindung.

---

## 3. Onboarding und Organisation

Beim ersten Start wird der Benutzer durch einen Einrichtungsprozess geführt.

Der Benutzer kann:

1. Einen Workspace erstellen.
2. Einen Organisationsnamen festlegen.
3. Ein Projektverzeichnis auswählen.
4. Eine Organisationsstruktur erstellen.
5. Beliebige Stellen definieren.
6. KI-Anbieter verbinden.
7. Stellen mit Agenten besetzen.
8. Kommunikationsregeln festlegen.
9. Berechtigungen vergeben.
10. Die Zusammenarbeit starten.

Folgende Organisationsvorlagen sollen verfügbar sein:

- Leere Organisation
- Softwareunternehmen
- Startup
- Forschungsgruppe
- Persönliches Assistenzteam
- Projektmanagement-Team
- Benutzerdefinierte Organisation

Keine Organisationsstruktur darf fest im Code verankert sein.

---

## 4. Dynamisches Rollen- und Agentensystem

Trenne grundsätzlich zwischen:

- Position
- Agent
- KI-Anbieter
- KI-Modell
- Berechtigungen
- Wissen
- Aufgaben
- Kommunikationsbeziehungen

Eine Position beschreibt die zu erfüllende Funktion.

Ein Agent ist die aktuelle Besetzung einer Position.

Ein KI-Modell ist die technische Grundlage des Agenten.

Beispiel:

Position: CTO
Agent: Atlas
Anbieter: OpenAI
Verbindung: Codex CLI
Modell: Benutzerdefiniert

Der Benutzer muss jederzeit die Möglichkeit haben, den Anbieter, das Modell oder den Agenten einer Position auszutauschen.

Die Position, ihre Aufgaben, Entscheidungen, Beziehungen und freigegebenen Wissensbestände bleiben erhalten.

Historische Nachrichten behalten die Identität ihres ursprünglichen Verfassers.

Vordefinierte, vollständig bearbeitbare Positionen:

- CEO – Chief Executive Officer
- CTO – Chief Technology Officer
- CFO – Chief Financial Officer
- COO – Chief Operating Officer
- CMO – Chief Marketing Officer
- CISO – Chief Information Security Officer
- Product Manager
- Project Manager
- Software Engineer
- Frontend Developer
- Backend Developer
- UI/UX Designer
- QA Engineer
- Researcher
- Reviewer
- Data Scientist
- Personal Assistant

Der Benutzer kann beliebig viele weitere Positionen erstellen.

Jeder Agent besitzt ein individuelles Profil mit:

- Name
- Avatar
- Farbe
- Position
- Beschreibung
- Systemprompt
- Verantwortungsbereich
- Fähigkeiten
- KI-Anbieter
- Modell
- Arbeitsverzeichnis
- Erlaubte Werkzeuge
- Berechtigungen
- Kommunikationspartner
- Gedächtnis
- Priorität
- Ressourcenlimits
- Aktivitätsstatus

Mehrere Agenten dürfen dieselbe Position und dasselbe Modell verwenden.

Agenten müssen sich duplizieren, deaktivieren, archivieren, exportieren und importieren lassen.

---

## 5. KI-Anbindungen

Entwickle ein einheitliches Provider-Adapter-System.

Unterstütze zunächst:

- OpenAI Codex CLI
- Anthropic Claude Code
- OpenAI API
- Anthropic API
- Ollama
- LM Studio
- OpenAI-kompatible Endpunkte

Bereite Erweiterungen für folgende Anbieter vor:

- Gemini CLI
- Weitere CLI-basierte KI-Agenten
- Lokale Sprachmodelle
- Benutzerdefinierte Provider
- MCP-Server

Jeder Provider muss dieselbe interne Schnittstelle implementieren.

Erforderliche Funktionen:

- Verbindung prüfen
- Authentifizierungsstatus prüfen
- Verfügbare Modelle ermitteln, sofern unterstützt
- Nachricht senden
- Antworten streamen
- Sitzung verwalten
- Sitzung fortsetzen
- Ausführung abbrechen
- Fehler behandeln
- Verfügbare Verbrauchsdaten erfassen
- Fähigkeiten des Providers melden

Nutze für Codex und Claude Code die offiziell dokumentierten CLI-Schnittstellen.

Bevorzuge bestehende lokale Anmeldungen, soweit dies vom Anbieter unterstützt und erlaubt wird.

Keine automatisierte Bedienung der ChatGPT- oder Claude-Weboberfläche.

Keine Extraktion von Browser-Cookies oder Zugangstokens.

Keine Umgehung von Nutzungslimits.

Keine automatische kostenpflichtige API-Nutzung als Fallback.

Zeige dem Benutzer eindeutig an, ob ein Agent über ein Abonnement, eine kostenpflichtige API oder ein lokales Modell arbeitet.

Kennzeichne nicht verfügbare Funktionen transparent.

---

## 6. Multi-Agent Communication Engine

Dies ist eine der zentralen Komponenten der Anwendung.

Alle Agenten müssen grundsätzlich miteinander kommunizieren können, sofern ihre Berechtigungen dies erlauben.

Unterstütze:

- Agent zu Agent
- Agent zu mehreren Agenten
- Benutzer zu Agent
- Benutzer zu mehreren Agenten
- Gruppenchat
- Projektchat
- Abteilungschat
- Direktnachrichten
- Diskussionsthreads
- Broadcast-Nachrichten
- Aufgabenübergaben
- Rückfragen
- Abstimmungen
- Gegenseitige Reviews
- Eskalationen

Verwende einen zentralen Message Bus mit persistenter Nachrichtenwarteschlange.

Jede Nachricht erhält mindestens:

- Eindeutige ID
- Absender
- Empfänger
- Projekt
- Konversation
- Zeitstempel
- Nachrichtentyp
- Priorität
- Zustellstatus
- Referenz auf vorherige Nachrichten
- Zugehörige Aufgabe
- Anhänge
- Verwendetes Modell

Agenten sollen andere Agenten direkt erwähnen und gezielt um Unterstützung bitten können.

Beispiel:

CTO:
"@CFO Bitte prüfe die laufenden Kosten dieser Architektur."

CFO:
"Die Infrastruktur würde voraussichtlich 80 Euro monatlich kosten. @CTO Gibt es eine lokale Alternative?"

CTO:
"@SoftwareEngineer Prüfe eine lokale SQLite-Lösung."

Die Kommunikation erfolgt automatisch über die Orchestrierung.

Der Benutzer muss keine Nachrichten manuell zwischen den Agenten kopieren.

Implementiere Schutzmechanismen gegen:

- Endlosschleifen
- Doppelte Nachrichten
- Unkontrollierte Agentenaufrufe
- Unnötigen Kontextverbrauch
- Wiederholte identische Diskussionen
- Überschrittene Ressourcenlimits

Konfigurierbare Standardgrenzen:

- Maximale Diskussionsrunden
- Maximale Agentenaufrufe
- Maximale Laufzeit
- Maximales Tokenbudget, sofern messbar
- Maximales Kostenbudget, sofern messbar
- Maximale parallele Prozesse

Bei Erreichen eines Limits pausiert die Anwendung die entsprechende Aufgabe und informiert den Benutzer.

---

## 7. Harness und Orchestrierung

Entwickle ein zentrales Agent Harness System.

Das Harness verwaltet den vollständigen Lebenszyklus jeder Aufgabe.

Grundablauf:

1. Benutzer erteilt einen Auftrag.
2. Orchestrator analysiert den Auftrag.
3. Geeignete Agenten werden ausgewählt.
4. Aufgaben werden aufgeteilt.
5. Abhängigkeiten werden bestimmt.
6. Agenten bearbeiten ihre Aufgaben.
7. Agenten tauschen Informationen aus.
8. Ergebnisse werden überprüft.
9. Fehler und Widersprüche werden behandelt.
10. Der Benutzer erhält ein zusammengefasstes Ergebnis.

Unterstütze verschiedene Arbeitsmodi:

### Direct Mode

Der Benutzer kommuniziert direkt mit einem Agenten.

### Team Mode

Mehrere ausgewählte Agenten arbeiten gemeinsam.

### Debate Mode

Agenten entwickeln zunächst unabhängige Positionen und diskutieren anschließend ihre Ergebnisse.

### Review Mode

Ein Agent erstellt ein Ergebnis und andere Agenten überprüfen es kritisch.

### Hierarchy Mode

Aufgaben werden entsprechend der Organisationsstruktur delegiert.

### Autonomous Mode

Agenten arbeiten innerhalb eines vorher festgelegten Auftrags, Budgets und Berechtigungsrahmens selbstständig.

### Roundtable Mode

Alle ausgewählten Agenten geben ihre Einschätzung ab. Ein Moderator fasst Übereinstimmungen und Meinungsverschiedenheiten zusammen.

Das Harness muss jederzeit pausierbar, fortsetzbar und abbrechbar sein.

Implementiere:

- Task Queue
- Event Bus
- Zustandsautomat
- Retry-Mechanismen
- Checkpoints
- Kontextverwaltung
- Fehlerbehandlung
- Tool Registry
- Permission Manager
- Session Manager
- Ressourcenverwaltung
- Audit Log
- Deadlock-Erkennung
- Schutz vor rekursiver Delegation

---

## 8. Benutzeroberfläche

Die Anwendung soll hochwertig, minimalistisch und professionell wirken.

Design-Inspiration:

- Obsidian
- VS Code
- Linear
- Discord
- Moderne KI-Entwicklungsumgebungen

Standardmäßig Dark Mode.

Zusätzlich Light Mode.

Farben:

- Hintergrund: #0D0E12
- Sidebar: #13151B
- Panels: #191C24
- Primärfarbe: #8B5CF6
- Sekundärfarbe: #38BDF8
- Erfolgreich: #22C55E
- Warnung: #F59E0B
- Fehler: #EF4444
- Text: #E5E7EB

Verwende dezente Animationen, klare Typografie und eine hohe Informationsdichte.

Keine überdimensionierten Marketing-Elemente.

Alle Panels müssen sich skalieren, ein- und ausblenden sowie nach Möglichkeit neu anordnen lassen.

### Linke Sidebar

- Workspace-Auswahl
- Dashboard
- Projekte
- Agenten
- Organisation
- Gruppenchats
- Direktnachrichten
- Graph View
- Aufgaben
- Wissensdatenbank
- Dateien
- Terminal
- Aktivitätsverlauf
- Einstellungen

### Zentraler Arbeitsbereich

Unterstütze Tabs und geteilte Ansichten.

Mögliche Inhalte:

- Agent Graph
- Gruppenchat
- Einzelchat
- Agentenprofile
- Aufgabenübersicht
- Dateien
- Markdown-Dokumente
- Organisationsstruktur
- Terminal

Mehrere Agenten müssen gleichzeitig nebeneinander angezeigt werden können.

Beispielsweise links Claude Code, rechts Codex und darunter ein gemeinsamer Chat.

### Rechte Sidebar

- Persönlicher Benutzerchat
- Aktive Agenten
- Aktuelle Aufgabe
- Agentenstatus
- Ausstehende Entscheidungen
- Berechtigungsanfragen
- Ressourcenverbrauch
- Details zum ausgewählten Graphknoten

### Unteres Panel

- Terminal
- Agent Logs
- Harness Events
- Fehler
- Hintergrundprozesse
- Tool-Aufrufe
- Systemmeldungen

### Statusleiste

- Aktiver Workspace
- Verbundene Provider
- Aktive Agenten
- Laufende Aufgaben
- Wartende Aufgaben
- Verbindung
- Ressourcenverbrauch
- Globaler Stop-Button

---

## 9. Interactive Agent Graph – Obsidian Graph View

Implementiere eine interaktive Netzwerkvisualisierung als eines der zentralen visuellen Features.

Visuelle Referenz:

https://www.reddit.com/r/ObsidianMD/comments/vj5kx5/graph_showcase_of_my_first_3_months_in_obsidian/

Die Darstellung soll sich an der Graph View von Obsidian orientieren.

Ein dunkler Hintergrund mit organisch angeordneten, farbigen und miteinander verbundenen Knoten.

Der Graph soll wie ein lebendiges neuronales Netzwerk wirken.

Die Positionen werden durch eine physikalische Force-Directed-Simulation berechnet.

### Knotentypen

- Benutzer
- Agenten
- Positionen
- Projekte
- Aufgaben
- Nachrichten
- Dokumente
- Wissenseinträge
- Entscheidungen
- Werkzeuge
- Tags

### Beziehungen

- Kommuniziert mit
- Delegiert an
- Arbeitet gemeinsam mit
- Gehört zu
- Verantwortlich für
- Überprüft
- Verwendet
- Referenziert
- Abhängig von
- Erstellt durch
- Widerspricht
- Genehmigt durch

### Visuelles Verhalten

- Aktive Agenten pulsieren dezent.
- Nachrichten werden als kleine Lichtimpulse entlang der Verbindung dargestellt.
- Die Richtung des Impulses entspricht der Nachrichtenrichtung.
- Häufige Kommunikation erzeugt stärkere Verbindungen.
- Zusammengehörige Agenten bilden organische Cluster.
- Inaktive Agenten werden abgedunkelt.
- Fehler werden rot markiert.
- Wartende Agenten werden gelb markiert.
- Abgeschlossene Aufgaben werden grün dargestellt.
- Die Knotengröße kann nach Aktivität oder Bedeutung bestimmt werden.
- Die Darstellung basiert ausschließlich auf tatsächlichen Ereignissen.

### Interaktionen

- Zoomen
- Verschieben
- Drag-and-drop
- Knoten fixieren
- Knoten suchen
- Vollbildmodus
- Mehrfachauswahl
- Kontextmenü
- Fokusmodus
- Nachbarschaftsansicht
- Filter
- Zeitraumauswahl
- Animationen pausieren
- Graph als Bild exportieren

Beim Anklicken eines Agenten öffnet sich dessen Detailansicht.

Beim Anklicken einer Verbindung wird die gesamte zugehörige Kommunikation angezeigt.

Beim Doppelklick auf einen Agenten öffnet sich ein Direktchat.

### Verschiedene Graphansichten

1. Agent Network
   Zeigt Agenten und ihre Kommunikationsbeziehungen.

2. Knowledge Graph
   Zeigt Wissen, Dokumente, Tags und Zusammenhänge.

3. Organization Graph
   Zeigt Positionen, Abteilungen und Hierarchien.

4. Task Graph
   Zeigt Aufgaben, Abhängigkeiten und Verantwortlichkeiten.

5. Live Activity Graph
   Zeigt aktuelle Kommunikation und laufende Prozesse.

6. Global Graph
   Kombiniert alle freigegebenen Knotentypen.

7. Local Graph
   Zeigt ausschließlich die direkte Umgebung eines ausgewählten Knotens.

Implementiere Filter für Tags, Agenten, Projekte, Knotentypen, Zeiträume und Beziehungsstärken.

Der Graph muss auch bei größeren Datenmengen bedienbar bleiben.

Verwende WebGL, Level-of-Detail, dynamische Beschriftungen und bei Bedarf Web Worker.

---

## 10. Integriertes Terminal

Implementiere ein vollständig funktionsfähiges Terminal innerhalb der Anwendung.

Verwende xterm.js und node-pty.

Unterstützte Shells:

Windows:
- PowerShell
- Windows PowerShell
- CMD
- Git Bash, sofern installiert
- WSL, sofern installiert

macOS:
- Zsh
- Bash
- Weitere installierte Shells

Funktionen:

- Mehrere Terminal-Tabs
- Geteilte Terminals
- Horizontale und vertikale Aufteilung
- Individuelle Arbeitsverzeichnisse
- Scrollback
- Copy and Paste
- Farbdarstellung
- Schriftgrößenanpassung
- Terminalsuche
- Prozessabbruch
- Sitzungsverwaltung
- Vollbildmodus
- Automatische Größenanpassung
- Transparente Prozessstatusanzeige

Jeder Agent kann eine eigene Ausführungsansicht erhalten.

Der Benutzer kann gleichzeitig folgende Inhalte beobachten:

- Codex CLI
- Claude Code
- Eigene Shell
- Agentenprozesse
- Build-Prozesse
- Tests
- Serverprozesse

Trenne interaktive Benutzerterminals von den durch das Harness verwalteten Agentenprozessen.

Agentenprozesse verwenden bevorzugt strukturierte CLI-Ausgaben.

Zeige ihre verfügbaren Ausgaben in einer terminalähnlichen Live-Ansicht an.

Erfinde keine Terminalausgaben.

Ermögliche dem Benutzer, bei unterstützten Sitzungen die Kontrolle zu übernehmen.

Verhindere eine gleichzeitige unkoordinierte Eingabe von Benutzer und Agent in dieselbe Sitzung.

Jede agentengesteuerte Befehlsausführung muss die vergebenen Berechtigungen beachten.

---

## 11. Persönlicher Benutzerchat

Implementiere einen dauerhaft verfügbaren Chat für den Benutzer.

Der Benutzer kann auswählen, an wen seine Nachricht gesendet wird:

- Einzelner Agent
- Mehrere Agenten
- Abteilung
- Gesamte Organisation
- Projektteam
- Orchestrator

Unterstütze:

- Markdown
- Codeblöcke
- Dateien
- Bilder bei kompatiblen Modellen
- Drag-and-drop
- Antworten
- Threads
- Reaktionen
- Erwähnungen
- Angeheftete Nachrichten
- Nachrichtensuche
- Streaming
- Nachrichtenbearbeitung
- Erneute Ausführung
- Gesprächsverzweigungen

Beispielbefehle:

@CTO Überprüfe die aktuelle Architektur.

@CFO Berechne die monatlichen Kosten.

@all Diskutiert die Vor- und Nachteile dieser Idee.

/team CTO CFO Reviewer

/debate Welche Datenbank ist sinnvoll?

/review Überprüft die letzten Änderungen.

/pause

/resume

/stop

/status

/summary

/approve

/reject

Der Benutzer kann jederzeit in eine laufende Agentendiskussion eingreifen.

---

## 12. Nachvollziehbarkeit und Historie

Jede relevante Aktion muss nachvollziehbar gespeichert werden.

Erfasse:

- Nachrichten
- Aufgaben
- Delegationen
- Entscheidungen
- Erkannte Konflikte
- Begründungen in Form ausgegebener Zusammenfassungen
- Dateiänderungen
- Tool-Aufrufe
- Terminalbefehle
- Prozessausgaben
- Fehlermeldungen
- Genehmigungen
- Zeitstempel
- Modellwechsel
- Ressourcenverbrauch

Zeige ausschließlich tatsächlich ausgegebene Informationen an.

Versuche nicht, verborgene interne Gedankengänge eines Modells auszulesen oder zu rekonstruieren.

Implementiere eine interaktive Timeline.

Der Benutzer muss nachvollziehen können:

- Wer hat die Aufgabe gestartet?
- Welcher Agent hat welche Aufgabe übernommen?
- Welche Informationen wurden weitergegeben?
- Wer hat wem widersprochen?
- Welche Änderungen wurden vorgenommen?
- Warum wurde eine Entscheidung getroffen?
- Welche Ergebnisse wurden überprüft?
- Welche Fragen sind noch offen?

Implementiere eine Replay-Funktion, die historische Ereignisse chronologisch im Graphen und Chat wiedergibt.

Ein Replay darf keine echten Befehle erneut ausführen und keine neuen Modellaufrufe verursachen.

Exportmöglichkeiten:

- Markdown
- JSON
- CSV
- HTML

---

## 13. Persistentes Gedächtnis

Jeder Agent besitzt ein langfristiges, verwaltbares Gedächtnis.

Unterscheide zwischen:

- Temporärem Sitzungskontext
- Persönlichem Agentengedächtnis
- Positionswissen
- Projektwissen
- Organisationswissen
- Benutzerpräferenzen
- Entscheidungsarchiv

Das Wissen wird lokal gespeichert.

Verwende SQLite als primäre Datenbank und optional Markdown-Dateien für menschenlesbare Wissenseinträge.

Unterstütze:

- Volltextsuche
- Tags
- Backlinks
- Querverweise
- Quellenangaben
- Versionierung
- Manuelle Bearbeitung
- Archivierung
- Löschen
- Kontextzusammenfassungen
- Optional lokale Embeddings

Agenten dürfen ausschließlich auf freigegebene Wissensbereiche zugreifen.

Ein Modellwechsel darf nicht zum Verlust des freigegebenen Projektwissens führen.

---

## 14. Aufgabenmanagement

Implementiere ein integriertes Kanban-System.

Status:

- Backlog
- Geplant
- In Bearbeitung
- Wartet auf Agent
- Wartet auf Benutzer
- Im Review
- Blockiert
- Abgeschlossen
- Abgebrochen

Jede Aufgabe enthält:

- Titel
- Beschreibung
- Verantwortliche Agenten
- Priorität
- Deadline
- Abhängigkeiten
- Unteraufgaben
- Fortschritt
- Akzeptanzkriterien
- Zugehörige Diskussion
- Artefakte
- Ergebnis

Agenten können Aufgaben erstellen, delegieren und überprüfen, sofern dies erlaubt wurde.

Eine Aufgabe darf erst als abgeschlossen gelten, wenn ihre Akzeptanzkriterien geprüft wurden.

---

## 15. Berechtigungen und Sicherheit

Implementiere ein rollenbasiertes Berechtigungssystem.

Berechtigungen umfassen:

- Dateien lesen
- Dateien erstellen
- Dateien bearbeiten
- Dateien löschen
- Terminal verwenden
- Programme starten
- Internetzugriff
- Git verwenden
- Abhängigkeiten installieren
- Andere Agenten kontaktieren
- Aufgaben delegieren
- Wissen bearbeiten
- Kostenpflichtige Modelle verwenden

Unterstütze drei Berechtigungsstufen:

- Immer erlauben innerhalb des definierten Bereichs
- Vorherige Genehmigung erforderlich
- Verboten

Standardmäßig minimale Berechtigungen.

Agenten dürfen ihre eigenen Berechtigungen nicht erhöhen.

Speichere Zugangsdaten über die sicheren Mechanismen des jeweiligen Betriebssystems.

Aktiviere Electron Context Isolation und Sandbox.

Deaktiviere Node Integration im Renderer.

Validiere sämtliche IPC-Nachrichten.

Verhindere unkoordiniertes gleichzeitiges Bearbeiten derselben Datei durch mehrere Agenten.

Verwende bei Bedarf Git Worktrees oder Dateisperren.

Implementiere einen globalen Emergency Stop.

Dieser muss alle verwalteten Agentenprozesse und laufenden Aufgaben kontrolliert stoppen können.

---

## 16. Dashboard

Das Dashboard zeigt:

- Aktive Agenten
- Verbundene KI-Anbieter
- Laufende Aufgaben
- Abgeschlossene Aufgaben
- Offene Entscheidungen
- Blockierte Prozesse
- Aktuelle Diskussionen
- Kommunikationsaktivität
- Ressourcenverbrauch
- Verfügbare Kosteninformationen
- Letzte Änderungen
- Systemstatus

Zeige eine kompakte Live-Vorschau des Agent Graphs.

Verwende ausschließlich reale Daten oder eindeutig gekennzeichnete Demodaten.

---

## 17. Beispiel eines vollständigen Workflows

Der Benutzer schreibt:

"Entwickelt gemeinsam eine Architektur für eine lokale
Yu-Gi-Oh!-KI, die durch Self-Play besser wird."

Daraufhin:

1. Der Orchestrator erstellt ein Projekt.

2. Der CTO entwickelt eine technische Architektur.

3. Der Researcher untersucht geeignete Lernverfahren.

4. Der CFO bewertet die Hardware- und Betriebskosten.

5. Der Software Engineer erstellt einen Implementierungsplan.

6. Der Reviewer überprüft die Vorschläge kritisch.

7. Die Agenten diskutieren ihre Ergebnisse miteinander.

8. Der CTO überarbeitet die Architektur.

9. Der Orchestrator erstellt eine Zusammenfassung.

10. Der Benutzer erhält ein Gesamtergebnis mit Alternativen,
    Risiken, offenen Fragen und empfohlenen nächsten Schritten.

Währenddessen kann der Benutzer jederzeit:

- Den Agent Graph beobachten.
- Die Diskussion live verfolgen.
- Einzelne Agenten befragen.
- Terminalausgaben betrachten.
- Aufgaben verändern.
- Entscheidungen genehmigen.
- Agenten austauschen.
- Die Zusammenarbeit pausieren oder stoppen.

---

## 18. Entwicklungsphasen

Arbeite inkrementell in funktionsfähigen Entwicklungsphasen.

### Phase 0 – Planung

- Anforderungen analysieren
- Architektur erstellen
- Datenmodell definieren
- Technische Risiken identifizieren
- Provider-Kompatibilität prüfen
- Meilensteine dokumentieren

### Phase 1 – Desktop-Grundgerüst

- Electron
- React
- TypeScript
- Navigation
- Skalierbare Panels
- SQLite
- Einstellungen
- Windows- und macOS-Unterstützung

### Phase 2 – Terminal und Provider

- Funktionierendes Terminal
- Mehrere Terminal-Tabs
- Codex CLI
- Claude Code
- Verbindungsprüfung
- Streaming
- Abbruch und Fehlerbehandlung

### Phase 3 – Agentensystem

- Positionen
- Agentenprofile
- Provider-Zuweisung
- Rollenwechsel
- Berechtigungen
- Organisationsverwaltung

### Phase 4 – Kommunikation

- Persönlicher Chat
- Gruppenchat
- Agent-zu-Agent-Kommunikation
- Persistente Historie
- Message Bus
- Erwähnungen
- Threads

### Phase 5 – Harness

- Orchestrierung
- Aufgabenverwaltung
- Delegation
- Review
- Ressourcenlimits
- Benutzerfreigaben
- Checkpoints

### Phase 6 – Graph View

- Interaktiver Agent Graph
- Live-Kommunikation
- Filter
- Wissensgraph
- Organisationsgraph
- Timeline
- Replay

### Phase 7 – Langzeitgedächtnis

- Wissensdatenbank
- Projektgedächtnis
- Kontextverwaltung
- Backlinks
- Suche
- Export und Import

### Phase 8 – Stabilisierung

- Integrationstests
- Sicherheitstests
- Performanceoptimierung
- Fehlerbehandlung
- Windows-Installer
- macOS-DMG
- Dokumentation

---

## 19. Definition of Done

Die erste produktiv nutzbare Version ist abgeschlossen, wenn:

- Die Anwendung auf Windows und macOS startet.
- Der Benutzer beliebige Positionen erstellen kann.
- Mindestens zwei echte KI-Agenten angebunden werden können.
- Codex und Claude Code gleichzeitig sichtbar sind.
- Beide Agenten automatisch miteinander kommunizieren können.
- Der Benutzer über einen gemeinsamen Chat eingreifen kann.
- Terminalbefehle tatsächlich ausgeführt werden können.
- Der Graph tatsächliche Kommunikation visualisiert.
- Positionen mit anderen Modellen besetzt werden können.
- Nachrichten nach einem Neustart erhalten bleiben.
- Laufende Prozesse pausiert oder gestoppt werden können.
- Berechtigungen tatsächlich durchgesetzt werden.
- Agentenschleifen zuverlässig begrenzt werden.
- Fehler transparent angezeigt werden.
- Tests und Installationsanleitungen vorhanden sind.

---

## 20. Verbindliche Entwicklungsregeln

Erstelle eine echte funktionsfähige Anwendung.

Keine reine Design-Demo.
Keine funktionslosen Buttons.
Keine vorgetäuschten Agentenverbindungen.
Keine erfundenen Terminalausgaben.
Keine fest einprogrammierten Antworten.
Keine als echt dargestellten Demodaten.
Keine unnötige Abhängigkeit von kostenpflichtigen APIs.

Erstelle vor der Implementierung folgende Dokumente:

- README.md
- ARCHITECTURE.md
- ROADMAP.md
- AGENTS.md
- SECURITY.md
- CHANGELOG.md

Dokumentiere wichtige Architekturentscheidungen.

Verwende sauberen, modularen und typisierten Code.

Prüfe nach jeder Entwicklungsphase:

- Was wurde implementiert?
- Welche Tests wurden durchgeführt?
- Was funktioniert tatsächlich?
- Welche Fehler sind bekannt?
- Welche Einschränkungen bestehen?
- Was ist der nächste Entwicklungsschritt?

Prüfe vor der Umsetzung die aktuellen offiziellen Dokumentationen aller verwendeten Provider und Bibliotheken.

Beginne mit Phase 0 und implementiere anschließend die Anwendung schrittweise.

Priorisiere eine funktionierende Ende-zu-Ende-Kommunikation zwischen zwei echten Agenten, bevor komplexe Zusatzfunktionen umgesetzt werden.