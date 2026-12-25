# Sicherheitsgrenzen

- Der Renderer erhält weder Node-Zugriff noch eine freie IPC- oder Shell-Schnittstelle. Navigation und neue Fenster sperren. Eingaben an der Prozessgrenze validieren.
- Nur vertrauenswürdige lokale CLI-Installationen verwenden. Authentifizierung bleibt in der CLI. Keine Cookies, Tokens oder Zugangsdaten in der NEXUS-Datenbank.
- Jeder Auftrag erfordert eine bewusste Benutzeraktion. Im Review geht der Auftrag an beide Anbieter und der Entwurf an den zweiten. Kontingente und Vertragsbedingungen der Konten gelten. Kein automatischer Wechsel auf API-Abrechnung.
- Die erste Stufe ist für Textaufträge vorgesehen. Ein separates Arbeitsverzeichnis und schreibgeschützte Ausführung ersetzen keine vollständige Betriebssystem-Isolation. Codex kann lokal lesbare Daten erreichen. Keine vertraulichen Daten oder fremden, ungeprüften Anweisungen verwenden.
- Die lokale Historie ist unverschlüsselt. Betriebssystemkonto schützen und nur bei geschlossener App sichern oder löschen.
- Vor einer Produktivfreigabe sind insbesondere Prozessbaumabbruch, Rechteprüfung, Datenabfluss, manipulierte Ausgaben und Betriebssystemunterschiede gesondert zu prüfen.
