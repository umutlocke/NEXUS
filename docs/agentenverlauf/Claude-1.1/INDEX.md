---
titel: "Claude-1.1 · Release und Updates"
typ: index
agent: Claude-1.1
chat: NEXUS 1.1
kennungen: [N03, N04, N05]
status: laufend
von: 2027-01-01
bis: 2027-01-01
aktualisiert: 2027-01-01
tags: [nexus, agentenverlauf, claude-1-1]
---

# Claude-1.1 · Release und Updates

Fork des Hauptchats [NEXUS 1](../Claude-1/INDEX.md), zuständig nur für die Prüfung von N03a, N04a und N05a–c. Bereinigte Zusammenfassung, kein Chatprotokoll.

| Datei | Zweck |
|---|---|
| [Übergabe an Claude NEXUS 1](../../uebergaben/N03-N05-INTEGRATION.md) | Ergebnis, Fehler, Tests, offene Punkte, Texte für zentrale Dokumente |
| [macOS-Konzept](../../planung/MACOS-UPDATES.md) | Vorschlag für direkte Updates auf dem Mac |

## Chronik · 01.01.2027

| Schritt | Ergebnis | Commit |
|---|---|---|
| Zusammenführung mit dem Beta-Upgrade | erledigt | [dd53103](https://github.com/umutlocke/NEXUS/commit/dd531038a7cab836eb69fe3fa292d86b0384faf4) · [[Git-Verlauf/dd531038a7ca]] |
| Notstopp bricht das Update ab | erledigt | [6452fb0](https://github.com/umutlocke/NEXUS/commit/6452fb04cbd728173053f2f690b74372e880e71f) · [[Git-Verlauf/6452fb04cbd7]] |
| Neustart im gebauten Paket geprüft | erledigt | [8f20bd9](https://github.com/umutlocke/NEXUS/commit/8f20bd99958d7f8c3a4217ad528e182467dc5c9d) · [[Git-Verlauf/8f20bd99958d]] |
| Echte Signaturen, Übergabe und Rückweg geprüft | erledigt | [a5a21cd](https://github.com/umutlocke/NEXUS/commit/a5a21cdb45ce015cf440c950ab91a47b152c4c41) · [[Git-Verlauf/a5a21cdb45ce]] |
| Startseite bremst nicht mehr | erledigt | [7a69dff](https://github.com/umutlocke/NEXUS/commit/7a69dff44a5db695a2dcbf56c28ca153d0d8876a) · [[Git-Verlauf/7a69dff44a5d]] |
| `main` mit L05b übernommen | erledigt | [b6d278a](https://github.com/umutlocke/NEXUS/commit/b6d278a85afab663b125b70bfd07b9a5ad199491) · [[Git-Verlauf/b6d278a85afa]] |
| Signaturprüfung trotz PowerShell-7-Modulen | erledigt | [bed0b0d](https://github.com/umutlocke/NEXUS/commit/bed0b0dc8756598e6672d671951ec4c80d759dfa) · [[Git-Verlauf/bed0b0dc8756]] |
| Startseite baut sich schneller auf | erledigt | [89138f9](https://github.com/umutlocke/NEXUS/commit/89138f94340f51f5f7ed7d521daa5a83c2c6bb5c) · [[Git-Verlauf/89138f94340f]] |

## Entscheidungen

- Auf dem Beta-Upgrade aufgesetzt und später `main` mit L05b übernommen, damit Claude NEXUS 1 nur einen geprüften Stand übernimmt.
- Den Probelauf auf einem eigenen Wegwerf-Branch gestartet, weil GitHub den Start von Hand erst nach der Übernahme in `main` anbietet.
- Die Regel für den Zertifikatswechsel streng gelassen. Sicherheit geht vor Bequemlichkeit.

## Gelernt

- Ein fehlgeschlagener Oberflächentest kann ein echter Produktfehler sein. `letters-ui` zeigte, dass die Animation das ganze Fenster bremst.
- Versteckte Testfenster zeichnen nur ein Bild je Sekunde. Feste Wartezeiten in solchen Tests sind unzuverlässig.
