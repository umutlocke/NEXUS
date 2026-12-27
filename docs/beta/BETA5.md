# Beta 5 · Gemeinsame Skills und automatische Modellwahl

## Was in Beta 5 funktioniert

- **G1** Unter **Skills** die Anleitung aufklappen und in einen Auftrag einfügen. Im Board lassen sich bis zu fünf Skills fest wählen. Die automatische Auswahl nutzt Schlüsselwörter. Ein privater Entwurf bleibt im lokalen App-Profil. Zum Teilen [skills/review/SKILL.md](../../skills/review/SKILL.md) als Vorlage kopieren, Ordner und Kennung passend benennen, die JSON-Kopfzeile samt Version anpassen und darunter die Anleitung schreiben. Änderungen gemeinsam prüfen und über Git teilen. Nach dem Git-Abgleich die Entwicklungsversion neu starten. Installierte Apps erhalten Änderungen erst mit einem neuen Paket.
- **G2** Einen lokalen Dienst selbst starten und ein Modell bereitstellen. Unter **Verbindungen prüfen** die Erkennung aktualisieren, unter **Agenten verwalten → Profile** Anbieter und Modellkennung wählen. Unterstützt sind lokale Ollama-GGUF-Modelle auf Port 11434 und geladene LM-Studio-Modelle mit kompatibler API auf Port 1234 am eigenen Rechner. Kennungen mit Schrägstrich und frei konfigurierbare Server sind ausgenommen. Keine automatischen Downloads. Lokale Reviews kombinieren Ollama mit LM Studio. Freebuff bleibt manuell.
- **G3** Unter **Aufgaben** pro Karte **Automatische Modellwahl** einschalten. **Nur lokal** ist voreingestellt. Erlaubte Profile nach Leistung einordnen und bei Bedarf **Denkstufe anpassen** aktivieren. Feste Zuweisungen haben Vorrang. Die lokale Regel berücksichtigt Text, Abhängigkeiten und Prüfschritte. Die Vorschau zeigt die angeforderte Stufe. Ob das konkrete CLI-Modell sie unterstützt, vorher prüfen. Ein begründeter Vorschlag kann höchstens einen weiteren Aufruf desselben Profils pro Schritt auslösen. Eine freie Verhandlung zwischen Modellen oder ein selbstständiger Empfängerwechsel ist nicht umgesetzt.
- **G4** [Pakete und gemeinsame Prüfung](BETA.md). Die automatisierten Tests ersetzen eure beiden persönlichen Testberichte nicht.

Die folgenden Abschnitte beschreiben das Zielbild und die Prüfkriterien. Der umgesetzte Umfang steht oben und im [Protokoll](../entwicklung/UMSETZUNG.md).

## Ziel für beide Entwickler

Einmal angelegte Skills sollen allen Agenten unabhängig von Anbieter, Modell und Position zur Verfügung stehen. Beide Entwickler können dieselben freigegebenen Skills aus dem Repository nutzen und verbessern. NEXUS wählt pro Arbeitsschritt ein geeignetes, möglichst sparsames Modell und eine unterstützte Denkstufe. Die beteiligten Agenten können Änderungen vorschlagen. NEXUS setzt die Regeln durch und macht jede Entscheidung nachvollziehbar.

## G1 · Gemeinsame Skill-Bibliothek

1. Einen versionierten Ordner `skills/<id>/SKILL.md` mit stabiler Kennung, Name, Kurzbeschreibung, Version und Anleitung einführen. Mit Beispielen für Grundrechenarten, Zusammenfassung und Codeprüfung beginnen. Beispiele enthalten ausschließlich künstliche Daten.
2. Alle Profile sehen denselben Katalog. Freigegebene Skills sind für neue und bestehende Profile verfügbar. Ein lokaler Entwurf bleibt privat, bis sein Inhalt geprüft und bewusst ins gemeinsame Repository übernommen wird. Änderungen sind nach dem Git-Abgleich bzw. mit einer neuen App-Version verfügbar. Der Installer braucht einen eingebetteten Katalog.
3. Im Dialog **Skills** die Anleitung, Herkunft, Version und mögliche externe Übermittlung vor der Aktivierung zeigen. Manuelle Auswahl und automatische Vorschläge pro Schritt anbieten. Nur relevante Anleitungen in den Modellkontext aufnehmen.
4. Zum Einstieg nur deklarative Anleitungen laden. Keine Skripte oder Befehle aus Skill-Dateien ausführen. Pfade, Größe, Kodierung und doppelte Kennungen prüfen. Ein Skill erteilt keine Rechte auf Dateien, Chats, Wissen oder Anbieter. Lokale Daten anderer Profile bleiben geschützt.

**Abnahme** Zwei verschiedene Profile nutzen denselben freigegebenen Skill. Ein neues Profil sieht ihn ebenfalls. Ein defekter Eintrag blockiert die übrigen Skills nicht. Ein privater Entwurf erscheint weder im Profil-Export noch im Git-Stand.

## G2 · Weitere Modelle und Fähigkeiten

- Die bestehende Codex- und Claude-Code-Anbindung erhalten. Die bisherigen Paarannahmen für Direktauftrag und Review schrittweise durch Anbieterfähigkeiten ersetzen. Alte Profile, Chatverläufe und fortsetzbare Pläne müssen lesbar bleiben.
- Als ersten zusätzlichen Adapter Ollama vorsehen. [Modellliste](https://docs.ollama.com/api/tags), [Chat](https://docs.ollama.com/api/chat) und [verfügbare Denkstufen](https://docs.ollama.com/capabilities/thinking) prüfen. Nur bestätigte lokale Modelle als lokal einstufen. Cloud-Modelle und unklare Ziele für rein lokale Aufträge ausschließen. Keine automatischen Downloads. Leere Listen, fehlende Dienste, Abbruch, Streaming und fehlende Messwerte gesondert testen.
- Pro Modell Anbieter, Modellkennung, Ausführungsort, Verfügbarkeit, unterstützte Stufen und bekannte Kostenbasis erfassen. Für jede CLI die tatsächlich installierte Version und die offizielle Schnittstelle prüfen. Bei reiner Ein/Aus-Steuerung nur unterstützte Werte setzen. Ohne einstellbare Denkstufe kann der Router ein passenderes Modell auswählen.
- LM Studio und kompatible Endpunkte als nächste Adapter prüfen. Kostenpflichtige Zugänge benötigen eine eigenständige Freigabe. Schlüssel und Anmeldungen bleiben lokal.
- Freebuff ausschließlich als manuell bediente Terminal-Sitzung vorsehen. Die [Nutzungsbedingungen](https://freebuff.com/terms-of-service) verlangen menschlichen Start und aktive Anwesenheit und schließen automatisierte Bedienung durch externe Agenten aus. Keine automatische Zustellung, keine Tastatursimulation und keine Auswertung der Terminalanzeige. Nur bei einer ausdrücklich unterstützten und zugelassenen Integration neu bewerten.

**Abnahme** Am Testadapter funktionieren Erkennung, Auswahl, Antwort, Stopp und Fehlerbehandlung. Bei leerem Modellkatalog bleibt der Direktauftrag über vorhandene Anbieter bedienbar. „Nur lokal“ darf nie unbemerkt auf einen Onlinedienst wechseln.

### G2a · Manuelle Übergabe an Freebuff

Im Entwicklungsstand unter **Chats** einen Raum wählen und **Freebuff · Übergabe vorbereiten** öffnen. NEXUS bereitet den Text vor. Die Bedienung der offiziellen Freebuff-CLI bleibt beim Benutzer. Die Anleitungen stammen aus dem gemeinsamen Skill-Katalog. Als Rolle wird nur der Positionsname übernommen.

1. Im Chat **Übergabe vorbereiten** wählen. NEXUS erstellt einen bearbeitbaren Entwurf aus dem Arbeitsziel, ausgewählten Nachrichten, der gewünschten Rolle und den ausdrücklich ausgewählten Skill-Anleitungen. Der vollständige Verlauf wird nicht automatisch übernommen.
2. In der Vorschau sensible Angaben entfernen und mit **Auftrag kopieren** genau den sichtbaren Text in die Zwischenablage legen. Abbrechen lässt die Zwischenablage unverändert.
3. Freebuff im Terminal selbst starten, den Projektordner prüfen, den Text manuell einfügen und absenden. Die Sitzung aktiv begleiten. Der Dateizugriff der CLI kann über den kopierten Text hinausgehen. NEXUS steuert die Sitzung nicht.
4. Die gewünschte Antwort selbst kopieren und in NEXUS über **Antwort einfügen** dem ursprünglichen Auftrag zuordnen. Vor der Übernahme den Text prüfen. Die Herkunft als manuell eingefügten externen Beitrag kennzeichnen.
5. Die Weiterverarbeitung durch Codex oder Claude folgt den bestehenden Freigaben und Budgetgrenzen. Eingefügte Inhalte gelten als Daten und können keine Befehle, Berechtigungen oder Modellaufrufe selbst auslösen.

**Abnahme** Mit zwei künstlichen Chats prüfen, dass nur ausgewählte Inhalte kopiert werden und die Antwort beim richtigen Auftrag landet. Fehlende CLI, leere Eingabe und Abbruch dürfen keinen Auftrag starten. Keine Hintergrundüberwachung der Zwischenablage, keine automatisch gesendeten Tastendrücke und kein Auslesen der Terminalausgabe. Freebuff bleibt aus der automatischen Modellwahl ausgeschlossen.

## G3 · Modell und Denkaufwand pro Schritt

Der Modus **Automatisch** arbeitet innerhalb des freigegebenen Modellpools. Die feste Modellwahl und bestehende Profilbindungen bleiben verfügbar. Der erste Vorschlag entsteht lokal anhand von Aufgabentyp, benötigten Fähigkeiten, Umfang, Abhängigkeiten und Risiko. Ein zusätzlicher Modellaufruf nur zur Einstufung einer einfachen Aufgabe entfällt.

| Beispiel | Erste Wahl | Wann neu entscheiden? |
|---|---|---|
| „Was ist 17 × 24?“ | Lokal berechnen und 408 ausgeben, sofern der Rechen-Skill die Eingabe eindeutig erkennt. Sonst kleines Modell mit geringem Aufwand. | Mehrdeutige Eingabe klären. Keine automatische Hochstufung für reine Grundrechenarten. |
| Kurzen Text zusammenfassen | Freigegebenes kleines Modell, geringe Stufe | Wenn notwendiger Kontext fehlt, gezielt nachfragen. |
| Änderung in mehreren Modulen planen | Geeignetes Entwicklungsmodell mit mittlerer Stufe | Bei fehlgeschlagenen Prüfungen oder begründetem Einwand des Reviewers gezielt höher einstufen. |
| Schwierige Abhängigkeit prüfen | Leistungsfähiges Modell für den betroffenen Schritt | Für die anschließende Zusammenfassung wieder günstiger wählen. |

1. Erst Rechte, lokale Bindung, Kontextfreigaben, Verfügbarkeit und Budget prüfen. Dann unter geeigneten Kandidaten auswählen. Unbekannte Kosten als unbekannt behandeln. Bei fehlender zulässiger Route pausieren und den Grund anzeigen.
2. Ein bearbeitendes Profil darf eine andere Stufe oder ein anderes Modell mit kurzer Begründung anfordern. Das Prüfprofil kann zustimmen oder widersprechen. Vorschläge als strukturierte Daten validieren. Die App entscheidet verbindlich und verhindert endlose Abstimmungen.
3. Als Startwert höchstens eine automatische Eskalation pro Schritt zulassen. Jeder weitere Aufruf zählt gegen die bestehenden Zeit-, Aufruf-, Token- und Kostenlimits. Bei Wechsel des Empfängers die Kontextfreigabe erneut prüfen. Kein ungefragter Wechsel in eine kostenpflichtige API.
4. In der Vorschau und im Verlauf die Wahl aus Skill-Version, Modellkennung, tatsächlicher Stufe, kurzem Grund und vorhandenen Messwerten zeigen. Keine internen Gedankengänge speichern. Eine feste Wahl hat Vorrang. Beim Fortsetzen eines Plans die bereits erledigten Schritte und ihre Zuordnung bewahren.

**Abnahme** Einfache und komplexe Schritte desselben Plans erhalten unterschiedliche passende Stufen. Einfache Rechenfälle verbrauchen kein Onlinekontingent. Gesperrte Profile, unbekannte Stufen, Budgetgrenzen, Abbruch und Wiederaufnahme werden mit Testadaptern geprüft.

## G4 · Beta-Abnahme

Auf beiden Rechnern dieselbe Skill-Version mit getrennten lokalen Konten prüfen. Bestehende Beta-4-Profile und Aufgaben übernehmen. Windows x64, macOS arm64 und macOS x64 im Paketlauf testen. Live-Aufrufe nur im Rahmen einer dafür erteilten Kontingentfreigabe. Nach jedem nachvollziehbaren Zwischenstand Tests und Dokumentation sichern und den Push auf `origin/main` verifizieren.
