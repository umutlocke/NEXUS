# Übergabedateien

Jede Kennung hat genau eine Datei `docs/uebergaben/<KENNUNG>.md`, zum Beispiel `M07.md`. Nur der zuständige Agent schreibt darin. So ändern nie zwei Agenten dasselbe Dokument.

Diese zentralen Dateien ändert nur der Integrationsverantwortliche: CHANGELOG.md, README.md, SECURITY.md, `docs/README.md` sowie UMSETZUNG.md, HANDOVER.md, ARCHITECTURE.md, ROADMAP.md, FREEBUFF.md und FREIGABEMATRIX.md. Texte dafür gehören in die passenden Abschnitte der Übergabedatei und werden bei der Integration übertragen.

Der verbindliche Status steht nur in [FREEBUFF.md](../ki-agenten/FREEBUFF.md). Die Übergabedatei enthält einen Vorschlag dafür.

## Vorlage

```markdown
# <Kennung> · <Titel>

Branch: `<agent>/<kennung>-<thema>` · Ausgangspunkt: <Commit>
Vorschlag für den Status: offen | teilweise | fertig, mit Begründung
Bereit zur Integration: nein | ja, Stand <Commit>

## Änderungen für den Nutzer
Text für das Changelog und die README.

## Umsetzung und Entscheidungen
Was gebaut wurde, welche Alternativen verworfen wurden, Fehlversuche.

## Gemeinsame Änderungen
Schema, IPC, Sicherheit, Abhängigkeiten, gemeinsame Oberfläche. Offene Abstimmungen.

## Sicherheit
Neue Kanäle, Rechte und Grenzen. Text für SECURITY.md.

## Tests
Befehl, Plattform, Ergebnis. Fehlgeschlagene und ausgelassene Prüfungen nennen.

## Offen
Grenzen, Risiken, nächster Schritt.
```

Keine privaten Chats, Zugangsdaten, lokalen Pfade oder Rohprotokolle eintragen.
