# NEXUS

Lokaler Desktop-Arbeitsplatz für nachvollziehbare KI-Aufträge. Erster Meilenstein ist ein Entwurf mit unabhängiger Prüfung. Die vollständige Zielbeschreibung steht in [PROJECT_SPEC.md](PROJECT_SPEC.md).

- [Umsetzung und Abnahme](UMSETZUNG.md)
- [Architektur und Datenmodell](ARCHITECTURE.md)
- [Entwicklungsplan](ROADMAP.md)
- [Sicherheitsgrenzen](SECURITY.md)
- [Änderungen](CHANGELOG.md)

## Entwicklungsstart

Node.js 26 mit npm und Git installieren. Im Repository nacheinander ausführen.

```sh
npm ci
npm test
npm start
```

In Windows PowerShell bei gesperrten Skripten jeweils npm.cmd verwenden. Der Desktop soll auch ohne angemeldete Anbieter starten. Für Online-Aufträge zuerst die gewünschte CLI separat anmelden. Details und Testschritte stehen im Umsetzungsprotokoll.
