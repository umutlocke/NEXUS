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

## Verlauf
| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|

## Entscheidungen
Je Entscheidung: Anlass, Wahl, Begründung, verworfene Alternativen.

## Fehlgeschlagene Wege
Was versucht wurde und warum es nicht funktioniert hat.

## Fehler und Lösungen
Symptom, Ursache, Lösung, Test, der den Fehler künftig findet.

## Gemeinsame Änderungen
Schema, IPC, Sicherheit, Abhängigkeiten, gemeinsame Oberfläche. Offene Abstimmungen.

## Sicherheit
Neue Kanäle, Rechte und Grenzen. Text für SECURITY.md.

## Tests
Befehl, Plattform, Ergebnis. Fehlgeschlagene und ausgelassene Prüfungen nennen.

## Offen
Grenzen, Risiken, Abhängigkeiten, nächster Schritt.

## Übergaben
Was andere Agenten wissen oder übernehmen müssen, mit ihrer Kennung.
```

Abschnitte ohne Inhalt mit „keine“ ausfüllen, damit nichts vergessen wirkt. Auf andere Kennungen mit relativem Link verweisen, zum Beispiel `[M07](M07.md)`. Bei der Integration gelangen die Dateien in den [Obsidian-Vault](../entwicklung/PROJEKTGEDAECHTNIS.md) und sind dort verknüpft.

Keine privaten Chats, privaten Vault-Inhalte, Zugangsdaten, lokalen Pfade oder Rohprotokolle eintragen.
