# NEXUS entwickelt NEXUS

Strategische Roadmap · 30.12.2026 · Ausgangspunkt [1b2f06a](https://github.com/umutlocke/NEXUS/commit/1b2f06a) · Vorschlag zur Entscheidung

**Erstes Produktversprechen:** Ein kleines Softwareteam übergibt NEXUS eine klar begrenzte Änderung und erhält einen prüfbaren Änderungsvorschlag mit Tests, Verbrauch und verknüpfter Dokumentation. Das Team entscheidet über die Übernahme.

**Nächste Entscheidung:** Zuerst diesen Ablauf am eigenen Projekt nachweisen. Den Ausbau zur allgemeinen Unternehmensplattform erst anhand wiederholter Nutzung und Zahlungsbereitschaft priorisieren. Die [Aufgabenliste](../ki-agenten/FREEBUFF.md) bleibt für Status und Abnahme maßgeblich. Die [technische Roadmap](../planung/ROADMAP.md) und die [Freigabematrix](../reviews/FREIGABEMATRIX.md) gelten weiter.

## Ausgangslage

Im Entwicklungsteam koordiniert ein Mensch sechs Chats. Er verteilt Aufträge, kopiert Ergebnisse, prüft Branches und hält GitHub und Obsidian zusammen. Die Frage für den ersten Piloten lautet: Wie viele dieser Handgriffe entfallen, ohne dass Qualität oder Kontrolle sinken?

Auf dem geprüften Hauptstand gibt es unter anderem Profile, Chat, Board, Git bis zum Push, Verbrauchsgrenzen, Notstopp und die lokale Notizauswahl. K03, J08 bis J10, L01, M07, M08 und die Chatarchivierung haben separate Arbeitsstände. Eine Patchbeilage ist noch kein eingebautes Feature. Vor dem Piloten den ausgewählten Stand und die verfügbaren Funktionen im Testprotokoll festhalten. Die [Integrationsreihenfolge](../ki-agenten/KOORDINATION.md) bleibt bestehen.

## Drei Perspektiven, drei Produktentscheidungen

Die Leitfragen übertragen Denkansätze von Naval Ravikant, Elon Musk und Tony Robbins auf NEXUS. Sie geben unsere Einschätzung wieder. Es liegen keine persönlichen Bewertungen oder Empfehlungen dieser Personen vor.

### Naval Ravikant · Was lohnt sich beim zweiten Auftrag schon wieder?

**Entscheidung:** Zuerst ein wiederverwendbares Team aus Planung, Entwicklung und Prüfung anbieten. Ein Profil behält Rolle, Qualitätskriterien und freigegebenes Wissen beim Modellwechsel. Der Nutzer kann die Vorlage exportieren und auf einem zweiten Rechner prüfen.

- Einmal erstellte Prüfschritte als versionierten Skill speichern. Vor jeder Wiederverwendung Herkunft, Änderungen und benötigte Rechte zeigen.
- Private Chats, Zugangsdaten und rechnergebundene Pfade aus den Vorlagen heraushalten. Ein neues Projekt erhält keine stillschweigende Lesefreigabe für frühere Projekte.
- **Messprobe:** Die zweite ähnliche Aufgabe mit derselben Vorlage starten. Einrichtungszeit und notwendige Korrekturen mit dem ersten Versuch vergleichen. Bei gleicher Qualität soll weniger Einrichtung anfallen.

### Elon Musk · Welcher Arbeitsschritt kann ganz entfallen?

**Entscheidung:** Den Weg zwischen Auftrag und Review verkürzen. GitHub bleibt für Versionsgeschichte und Prüfung zuständig, Obsidian für das verknüpfte Wissen. NEXUS führt die Ergebnisse in einer Ansicht zusammen.

| Heute | Angestrebter Ablauf | Bewusste Grenze |
|---|---|---|
| Auftrag in mehrere Chats kopieren | Aus dem Ziel einen Plan mit Verantwortlichen erstellen | Mensch bestätigt Umfang und Budget |
| Modelle und Denkstufen einzeln wählen | Erst Regel oder lokales Werkzeug prüfen, dann passende Modelle vergleichen | Nur erlaubte Datenziele und Kosten |
| Bearbeitete Dateien manuell abgleichen | Getrennte Arbeitskopien und gemeinsamer Vergleich | Kein Überschreiben fremder Arbeit |
| Testfehler mehrfach weiterreichen | Fehler dem Auftrag zuordnen und einmal gezielt korrigieren lassen | Beim zweiten Fehlschlag anhalten |
| Changelog, Board und Vault getrennt pflegen | Aus einem geprüften Ergebnis Entwürfe mit Commit-Verweis erzeugen | Veröffentlichung und Merge bleiben freigabepflichtig |

**Messprobe:** Kontextwechsel, manuelle Übergaben und aktive Bedienminuten pro abgenommener Änderung zählen. Ein Wechsel zu Freebuff bleibt eine manuelle Übergabe, solange kein zulässiger automatischer Zugang vorliegt. Keine Kontobeschränkungen umgehen.

### Tony Robbins · Für welchen konkreten Nutzen zahlt ein Team?

**Entscheidung:** Zuerst Entwicklerduos und kleine Softwareteams ansprechen, die schon mehrere KI-Werkzeuge verwenden. Die erste Verkaufsdemo zeigt einen echten, nachvollziehbaren Auftrag. Agenturen folgen nach nachgewiesener Projekttrennung.

- **Einstieg:** „Wie lange hast du beim letzten Auftrag damit verbracht, Ergebnisse zwischen Chats, Git und Dokumentation zu übertragen?“ Den letzten konkreten Fall zeigen lassen.
- **Demo in fünf Minuten:** Ziel eingeben, Plan und Budget prüfen, zwei isolierte Änderungen zeigen, Fehler und Korrektur nachvollziehen, Diff und Dokumentation öffnen. Vorbereitete Ergebnisse als Aufzeichnung kennzeichnen.
- **Angebot:** Zweiwöchiger Pilot für ein Entwicklerduo mit eigener Testaufgabe. Lizenz und externe Modellkosten getrennt ausweisen. Als Preishypothese 29,99 € pro Pro-Nutzer und Monat testen. Keine stillschweigende Verlängerung.
- **Messprobe:** Interessierte Teams zählen, die selbstständig einen zweiten Auftrag abschließen und danach einen bezahlten Folgemonat wählen. Lob und Demoaufrufe getrennt erfassen.

## Reihenfolge und Entscheidungspunkte

Die folgenden Schwellen sind Vorschläge für den Pilotversuch. Sie sind weder Messwerte noch Lieferzusagen. Ein Schritt beginnt erst, wenn seine Voraussetzungen erfüllt sind.

| Schritt | Ergebnis und technische Voraussetzungen | Weiter, wenn … |
|---|---|---|
| 0 · Ausgangswert | Projektleitung und zweiter Entwickler dokumentieren drei typische heutige Abläufe. Integration prüft Zweige, Patches, Rechte, Sicherung und Wiederanlauf. | Ein reproduzierbarer Teststand und drei Vergleichsfälle liegen vor. |
| 1 · Ein Auftrag bis zum Review | O01, O02 und O04 im kleinsten sinnvollen Umfang mit M07, J08, J09 und J12 verbinden. Ergebnisse über OB03 und OB07 verknüpfen. | Zwei Arbeitskopien bleiben getrennt. Konflikt und Budgetstopp funktionieren. Ein Dritter kann Ergebnis, Test und Commit finden. |
| 2 · Wiederverwendung und Kosten | L01, J10, J11, K08 bis K11, K13 bis K15 mit ihren jeweiligen Voraussetzungen nutzen. K03 vor K04 und K05 integrieren. | Derselbe Ablauf funktioniert im zweiten Projekt ohne private Datenübernahme. Der Vergleich erfüllt die unten genannten Qualitäts- und Zeitziele. |
| 3 · Geschlossene Beta | O05 und A01 bis A05 ergänzen den internen Test. M08 am gemeinsamen Stand messen. Fünf externe Teams nach Zustimmung einladen. | Mindestens drei Teams nutzen den Ablauf erneut, mindestens zwei entscheiden sich für den bezahlten Folgemonat. Sonst Ursachen vor Ausbau klären. |
| 4 · Veröffentlichung und Ausbau | N01 bis N06 und Plattformabnahmen nach Freigabematrix. Danach weitere Branchen, Cloud-Angebot und Vorlagen testen. | Freigabe je Plattform dokumentiert, Supportaufwand gemessen und Betrieb wirtschaftlich tragfähig. |

## Praxistest am eigenen Projekt

**Beispielauftrag:** „Zeige nach einer fehlgeschlagenen Git-Aktualisierung eine verständliche Meldung mit nächstem sicheren Schritt und ergänze den zugehörigen Test.“ Ausschließlich ein Test-Repository mit künstlichen Daten verwenden.

1. Der Projektleiter bestätigt Ziel, bearbeitbare Dateien, zulässige Anbieter und Budget. Standard für die technische Probe sind simulierte Antworten und null bezahlte Aufrufe.
2. Ein Agent bearbeitet die Anzeige, ein zweiter die Tests in getrennten Arbeitskopien. Der Prüfer erhält nur die erforderlichen Änderungen. Bei unklarer Zuordnung fragt NEXUS nach.
3. Einen Konflikt und einen Verbindungsabbruch kontrolliert nachstellen. Keine doppelte Zustellung, keine automatische Seitenwahl, keine Wiederholung bei unklarem Verbrauch. Notstopp und Wiederanlauf prüfen.
4. Eine zweite Person prüft das Ergebnis vom Board aus. Sie muss den Diff, die Testergebnisse, die Kostenangabe und die verknüpfte Entscheidung ohne Suche in privaten Chats finden.
5. Erst nach Freigabe übernehmen. Die bestätigte Commit-ID im Projektverlauf verknüpfen. Eine abgelehnte Änderung bleibt nachvollziehbar und getrennt.

### Vergleich und Abbruchregeln

Je eine Fehlerkorrektur, eine kleine UI-Änderung und eine Dokumentationsänderung in vergleichbaren Varianten manuell und mit NEXUS durchführen. Gleiche Abnahmekriterien, ähnliche Komplexität und wechselnde Reihenfolge verwenden. Wiederholungen und Korrekturen mitzählen. Die kleine Stichprobe dient zur Orientierung.

| Kennzahl | Erfassung | Vorgeschlagene Schwelle |
|---|---|---|
| Aktive Bedienzeit | Minuten für Eingabe, Übergaben, Kontrolle und Nacharbeit. Wartezeit separat messen. | Median der paarweisen Einsparung mindestens 30 % |
| Manuelle Übergaben | Jedes Übertragen eines Auftrags oder Ergebnisses zwischen Werkzeugen | Mindestens halb so viele über alle Fälle |
| Qualität | Vorher festgelegte Tests und unabhängige Sichtprüfung | Alle Pflichtprüfungen bestanden, keine zusätzliche kritische Abweichung |
| Kosten | Gemeldete Modellkosten einschließlich Fehlversuchen je abgenommenem Auftrag | Im genehmigten Budget. Fehlende Beträge als unbekannt ausweisen |
| Einstieg | Vom ersten Öffnen bis zum ersten prüfbaren Ergebnis mit Vorlage | Zielwert fünf Minuten im begleiteten Test |

Zeitersparnis pro Paar = (manuelle Minuten − NEXUS-Minuten) / manuelle Minuten. Fälle ohne messbaren Ausgangswert separat ausweisen. Fehlgeschlagene Versuche bleiben im Bericht. Bei Rechteverletzung, Datenverlust, unzulässiger Übertragung oder doppelter Abrechnung sofort stoppen und den Vorfall klären.

**Protokoll je Fall:** Test-ID · Stand · Betriebssystem · Aufgabe · Freigaben · aktive Minuten · Wartezeit · Übergaben · Nacharbeit · Kosten oder unbekannt · Prüfung · Commit · Entscheidung. Nur bereinigte Nachweise ins Repository übernehmen.

## Zuordnung der 15 Strategieideen

P01 bis P15 sind Verweise auf die ursprüngliche Diskussion. Sie eröffnen keine zweite Aufgabenliste. Die genannten Kennungen decken teils nur die Voraussetzungen ab. Neue Arbeit erfordert eine eigene Entscheidung.

| Idee | Vorhandene Anknüpfung | Empfehlung |
|---|---|---|
| P01 Wiederkehrende Aufgaben erkennen | K13, OB07 | Muster zunächst manuell markieren, spätere Erkennung freiwillig testen |
| P02 Arbeitsabläufe wiederverwenden | K10, K11, J11 | Bestätigten Ablauf als Skill speichern, Version vor Import prüfen |
| P03 Unternehmen aus Beschreibung | L01, O01, O02 | Zuerst eine anpassbare Vorlage für ein Entwicklerteam |
| P04 Mitarbeiter automatisch auswählen | O02, K08 | Rolle vor Modell wählen, Auswahl begründen |
| P05 Kosten optimieren | K02, K08, K13, K14 | Kosten je akzeptiertem Ergebnis vergleichen, Qualität als Bedingung |
| P06 Fehler selbst korrigieren | M07, O04, O05 | Eine begrenzte Korrektur nach eindeutigem Testfehler |
| P07 Entscheidungen dokumentieren | OB03, OB07, L12 | Quelle, Freigabe und Commit verknüpfen |
| P08 Modellübergreifendes Gedächtnis | L09, K15, OB04, OB05, OB09 | Projektgrenzen und Widerruf vor automatischem Abruf |
| P09 Tagesbericht | L10, K02, OB07 | Erst bei Bedarf offene Entscheidungen, Risiken und Verbrauch bündeln |
| P10 Zeit und Kosten messen | K02, K13, K14 | Zeit zunächst über das Pilotprotokoll erheben |
| P11 Werkzeuge verbinden | K12, M01, M02 | Nur den häufigsten verbleibenden Medienbruch automatisieren |
| P12 Digitale Unternehmen übertragen | J10, J11, L01 | Vorschau und Rechteprüfung auf dem Zielgerät |
| P13 Marktplatz | Neue Produktentscheidung | Zurückstellen, bis externe Teams eigene Vorlagen wiederholt teilen wollen |
| P14 Begrenzte Autonomie | O04, M05, M07 | Freigabestufen, Grenzen und Notstopp gemeinsam abnehmen |
| P15 Simulation vor Ausführung | O01, O04 | Zuerst Planvorschau mit Empfängern, Änderungen und offenen Kosten |

## Übergabe zur Integration

Die Integrationsleitung kann diesen Entwurf nach Zustimmung in der [Roadmap](../planung/ROADMAP.md) verlinken. Die Entwicklungsleitung entscheidet über neue Kennungen in [FREEBUFF.md](../ki-agenten/FREEBUFF.md). Der erste Pilot benötigt eine Person für die Durchführung und eine zweite für die unabhängige Prüfung.

**Verlauf:** 30.12.2026 · Branch `codex/strategie-roadmap` · Die drei Perspektiven wurden in einem gemeinsamen Dokument zusammengeführt. Eine zusätzliche Aufgabenliste wurde verworfen, weil sie bestehende Zuständigkeiten verdoppeln würde. Der verbindliche Commit ist in der [Dateihistorie](https://github.com/umutlocke/NEXUS/commits/codex/strategie-roadmap/docs/uebergaben/STRATEGIE.md) und im lokalen Projektrückblick verknüpft.

**Gemeinsame Änderungen und Sicherheit:** Nur Dokumentation. Keine Änderungen an App, Berechtigungen, Datenbank oder Abhängigkeiten. Keine echten Modellaufrufe und keine externe Kundenansprache. Offene Punkte sind die Entscheidung zum Pilotumfang und die Erhebung echter Vergleichswerte.

**Prüfung:** Windows, npm run build und npm test -- --maxWorkers=1 bestanden (381 Tests in 49 Dateien). Alle 15 Ideen zugeordnet und relative Dokumentziele geprüft. Die Pilotziele sind noch nicht validiert.
