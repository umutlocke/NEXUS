# NEXUS

**0.1.0 · Entwicklungsstand für Windows** — In diesem vorbereiteten Ordner [NEXUS.cmd](NEXUS.cmd) doppelklicken. Nach Änderungen am Code mit `npm start` neu bauen. Für einen frischen Checkout gilt die Anleitung unten.

![Desktop mit Anbieterstatus bei der Windows-Abnahme](Vorschau.png)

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
