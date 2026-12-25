# Übergabe für die gemeinsame Entwicklung

## 4c · Erwähnungen, Weitergabe und Threads

Die Empfängeranzeige ist eine Vorschau. Die verbindliche Auflösung liegt in core/chat.ts und shared/routing.ts. Verteiler werden niemals aus frei gelieferten Profil-IDs allein gebildet. Bei unklaren Namen bleibt der Versand gesperrt. Die Zustellung zwischen Profilen ist durch ein Absenderzitat nachvollziehbar. Beim Testen von 4b musste der vorher noch nicht versionierte UI-Code separat ergänzt werden. Für Checkouts von 4b daher mindestens 092a21d verwenden.

## 4b · Direkt- und Gruppenchats

Einstieg über ui/chats.tsx und core/chat.ts. Neue Räume hängen an Profil-IDs statt am Anbieter, damit zwei Profile derselben CLI unabhängig antworten können. Der Test node tests/chat-ui.mjs verwendet eine isolierte Datenbank mit gesperrtem Onlinezugriff. Räume bleiben beim Neuladen erhalten. Für geänderte Mitglieder einen neuen Raum anlegen.

## Arbeitsablauf auf beiden Rechnern

1. Im Repository mit `git status -sb` auf eigene Änderungen prüfen. Eigene Arbeit auf einem eigenen Branch sichern. Auf einem sauberen main mit `git pull --ff-only origin main` aktualisieren.
2. Für parallele Arbeit z. B. `git switch -c feature/chat-suche` verwenden. Bei einer frischen Kopie `npm ci` ausführen. Nach Änderungen mit `npm start` neu bauen. NEXUS.cmd kann noch einen früheren Build öffnen.
3. `npm run build` und `npm test` ausführen. Unter Windows zusätzlich `npm run smoke` für den Desktop. Live-Tests benötigen ausdrückliche Kontingentfreigabe. Unter PowerShell bei Bedarf npm.cmd verwenden.
4. Zusammengehörige Änderungen mit aussagekräftigen Commits sichern. Über `git push -u origin HEAD` den eigenen Feature-Branch hochladen und gemeinsam per Pull Request prüfen. Keine vertraulichen Projektinhalte oder Profile einchecken.
5. Mit `git log --oneline --graph --all -20` die letzten Schritte und mit `git show COMMIT` die Änderungen eines Zwischenstands ansehen. Die lokalen SQLite-Datenbanken werden nicht über GitHub synchronisiert.

## Freebuff

Die [offizielle Beschreibung](https://freebuff.com/perspectives/blog/solution-recommendation/opencode-is-free-to-install-not-to-run-freebuff-is-the-free-coding-agent-with-no) beschreibt eine interaktive CLI. Bei vorhandener Installation in NEXUS **Terminal → Neues Terminal** wählen und `freebuff` im gewünschten Projektordner starten. Auf diesem Entwicklungsrechner war der Befehl im PATH nicht verfügbar. Keine Installation oder Anmeldung vorgenommen. Freebuff läuft mit Benutzerrechten außerhalb der NEXUS-Profilregeln. Vor der Nutzung mit privaten Daten die Anbieterbedingungen prüfen. Für automatische Zustellung fehlt ein unterstützter nichtinteraktiver Aufruf. Keine Auswertung von Terminalbildschirmen als Nachrichtenprotokoll.

## 4a · Lokale Zustellung

Das bestehende Review speichert höchstens eine Nachricht pro Absender und Lauf. Diese Einschränkung bleibt für alte Verläufe erhalten. Neue Chats verwenden eigene Tabellen, damit dieselbe Person beliebig oft schreiben kann. Ein separates Zustellobjekt pro Empfänger erlaubt unabhängige Fehler. Der erste Build beanstandete eine zu breite Typannahme beim Laden der Elternnachricht. Die Abfrage ist jetzt auf genau die drei gelesenen Spalten typisiert. Einstieg in core/bus.ts und tests/bus.test.ts. Nächster Schritt ist der Anschluss von IPC und Oberfläche.
