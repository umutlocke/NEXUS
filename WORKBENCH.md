# NEXUS Workbench

Diese Arbeitskopie setzt auf NEXUS-RAM auf. Die Versionsnummer bleibt bis zur Paketabnahme bei 0.9.0-beta.7. Die Oberfläche verwendet React, bestehende Lucide-Symbole und CSS. Weder Abhängigkeiten noch Datenbank, Modellaufrufe und IPC-Verträge wurden für die neue Oberfläche geändert.

## Bedienung

- Die Seitenleiste gruppiert Ausführen, Kontext und System. Das Suchfeld filtert lokale Auftragstitel. Das bisherige Dashboard heißt Leitstand.
- Im Auftrag stehen Entwurf und Prüfung nebeneinander. Der mittlere Schalter tauscht die Anbieter. Die Farbe kennzeichnet die Rolle. Bei einem Wechsel prüft die Wissensauswahl erneut die Empfänger. Direktaufträge verwenden nur den ersten Anbieter.
- Die Startprüfung nennt fehlende Verbindungen und gesperrte Aktionen. Bei Rückfragen bleibt der Bestätigungsdialog des Hauptprozesses maßgeblich. Eine bestandene Vorprüfung garantiert weder die Freigabe noch die Verfügbarkeit eines Modells beim Start.
- Bei Reviews wechselt der Knopf Nebeneinander zwischen Verlauf und Gegenüberstellung. Die Zeiten stammen aus gespeicherten Nachrichten. Eine Live-Vorschau ist bis zur bestätigten Antwort unvollständig. Einzelaufträge liefern Text. Entscheidungen über Aufgaben bleiben im Board.
- Board und Liste nutzen dieselbe Suche und dieselben Kartendaten. In der Liste reduziert Kompakt den Zeilenabstand. Ein Klick auf einen Titel lädt die vollständige Karte.
- Unten lassen sich Terminal, Verbindungen und die vier jüngsten Einzelaufträge ausklappen. Beim Einklappen bleiben Terminal-Sitzungen aktiv. Das Terminal behält einen dunklen Hintergrund für ANSI-Farben.
- Das Farbsystem liegt in ui/workbench.css. Graphbeschriftungen reagieren auf den Darstellungswechsel. Dauerhafte Einstellungen für Automatik, Rückspulen, Klänge oder neue Zugriffsrechte wurden nicht eingeführt.

## Abnahme

Mit Node 26 und den festgeschriebenen Abhängigkeiten im Projektordner ausführen.

```sh
npm ci
npm run build
npm test
npm run test:ram
npm run test:desktop
npm run test:dashboard
npm run test:projects
npm run test:profiles
```

Danach mit einem separaten Testprofil bei 930 × 660 und 1280 × 840 beide Farbschemata, Tastaturfokus, lange Profilnamen, ausgeklapptes Terminal, Graph-Zoom und Scrollverhalten in der Gegenüberstellung prüfen. Die letzte Desktop-Abnahme und ein Vergleich der Renderer-Speichernutzung stehen aus.

## Lokale Prüfung

Die npm-Registry und GitHub waren nicht erreichbar. npm run build und npm test scheiterten an fehlenden lokalen Werkzeugen. In einer getrennten Umgebung liefen der isolierte Kernbuild, die zwölf RAM-Regressionstests und der Lasttest mit Node 24, TypeScript 5.9 und Zod 4.5 aus dem Cache. Die React-Ansichten wurden isoliert typgeprüft, mit einer Ersatzdeklaration für lucide-react und erzeugten Schnittstellen für die native Terminal- und Graphansicht. Die Desktop-Testskripte bestanden die Syntaxprüfung.

Für die separate HTML-Vorschau wurden fünf Ansichten mit React 19 und synthetischen Testdaten in beiden Farbschemata statisch gerendert. Sie verwendet lokale Lucide-Symbole. Nur der obere Ansichts- und Farbwechsel ist interaktiv. Die Ausführung in Electron, das endgültige Layout und die echten Bedienabläufe sind noch nicht verifiziert.
