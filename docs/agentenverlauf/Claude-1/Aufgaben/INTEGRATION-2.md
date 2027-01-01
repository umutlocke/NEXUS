---
titel: "Zweite Gesamtintegration"
typ: aufgabe
agent: Claude-1
chat: NEXUS 1
kennungen: [J07, K03, M07, L01, J09, J10, K04, L03, L11, K05]
status: laufend
von: 2026-12-30
bis: 2026-12-30
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-1]
---

# Zweite Gesamtintegration

Zurück zum [Index](../INDEX.md). Prüfungen, Testergebnisse und offene Punkte stehen im [Integrationsbericht](../../../reviews/INTEGRATION-2026-12-30.md).

**Auftrag:** Alle fertigen Branches in geprüften Etappen zusammenführen, K03 zuerst, M08 nicht.

| Etappe | Ergebnis | Commit |
|---|---|---|
| 1 | Push-Tests aus J07 | [6d364c4](https://github.com/umutlocke/NEXUS/commit/6d364c4403ce9420c9cef2021f7de07df5603a48) · [[Git-Verlauf/6d364c4403ce]] |
| 1 | OpenAI API für Direktaufträge | [45d6718](https://github.com/umutlocke/NEXUS/commit/45d6718d78355ccc99183e356300c1048572dc6c) · [[Git-Verlauf/45d6718d7835]] |
| 2 | Privates Chatarchiv mit zusätzlicher Sperre, Agentenverläufe | [66d3404](https://github.com/umutlocke/NEXUS/commit/66d3404e551d51f045016f948e4ec2331c88dccc) · [[Git-Verlauf/66d3404e551d]] |
| 3 | Warteschlange | [e7eb08d](https://github.com/umutlocke/NEXUS/commit/e7eb08de22c82fdc82278b8996ca0b1671ad346c) · [[Git-Verlauf/e7eb08de22c8]] |
| 3 | Einrichtungsassistent | [26851bd](https://github.com/umutlocke/NEXUS/commit/26851bd7549563feea4d6fc96778ddce3018295c) · [[Git-Verlauf/26851bd75495]] |
| 3 | Einreihen aus der Oberfläche, Schema 6 | [d1b39cf](https://github.com/umutlocke/NEXUS/commit/d1b39cf59ea0324afb06e7279322d8ec1c3c9573) · [[Git-Verlauf/d1b39cf59ea0]] |
| 4 | Worktrees mit gemeinsamer Sperre, Schema 7 | [836aec7](https://github.com/umutlocke/NEXUS/commit/836aec7a9bb453236721cf375be471253aa67742) · [[Git-Verlauf/836aec7a9bb4]] |

**In `main`:** Etappe 1 mit [Pull Request 3](https://github.com/umutlocke/NEXUS/pull/3), Etappen 2 und 3 mit [Pull Request 4](https://github.com/umutlocke/NEXUS/pull/4), Etappe 4 mit [Pull Request 5](https://github.com/umutlocke/NEXUS/pull/5). K04 folgte mit [Pull Request 6](https://github.com/umutlocke/NEXUS/pull/6). Alle gab ein Entwickler ohne Ergebnisse von GitHub frei, weil dort über eine Stunde kein Rechner zugeteilt wurde.

**Etappe 5:** J10 mit Schema 8, in `main` mit [Pull Request 7](https://github.com/umutlocke/NEXUS/pull/7). Erste Etappe mit grünen Ergebnissen auf allen drei Plattformen.

**Etappe 6:** L03 und L11, dazu neun wirkungslose Wartestellen in Oberflächentests korrigiert. In `main` mit [Pull Request 8](https://github.com/umutlocke/NEXUS/pull/8).

**Etappe 7:** K05 mit zusätzlichen Tests für Zielwechsel und wartende Aufträge. In `main` mit [Pull Request 9](https://github.com/umutlocke/NEXUS/pull/9).

**Zwischenschritt:** Tests an der Zeitgrenze beschleunigt. Dabei fiel auf, dass Windows Prozessabfragen zeitweise verweigert, Einzelheiten im Integrationsbericht.

**Etappe 8:** K06 und K07 mit zusätzlichen Tests für Notstopp und Obsidian-Notizen bei gemischten Reviews.

**Etappe 9:** K08 und K09. Nach einem Notstopp bleibt das Ausfallprofil erhalten, lokale Zeitlimits werden erkannt.

**Etappe 10:** Lokale Modelle mit Herstellernamen, getrennten Zeitlimits und geprüftem Routing. Vorgängerbranches waren enthalten und wurden nicht doppelt übernommen.

**Etappe 11:** M08 Langzeitstabilität. Graph mit nachgeladenen Texten und freier Prüferwahl aus K07 vereint.

**Etappe 12:** L05a mit lesbaren Nachrichten. Die schon in M08 enthaltene Scrollkorrektur wurde nicht doppelt übernommen.

**Etappe 13:** Beta-Upgrade mit U2 und U3 und K09c. Claude 2 hatte den Absturz im Ersatzlauf gründlicher behoben, diese Fassung gilt. Schema 9 vergeben.

**Etappe 14:** L05b mit Suche, Anheften und Zitaten. Zitate gehen ohne Auswahl nur an Profile, die den Text schon kennen.

**Etappe 15:** Skills mit Austausch und Projektgedächtnis. Erste Prüfung unter Windows und in der App, dabei mehrere Fehler behoben. Schema 10 vergeben.

**Etappe 16:** Sicherung der Skills. Reste eines Absturzes und kurze Dateisperren blockieren Sicherung und Upgrade nicht mehr.

**Etappe 17:** Terminalverwaltung. Die Ansicht war in der App kaum benutzbar und wurde korrigiert. Ein neuer Test bedient echte Shells.

**Nicht integriert:** J08. Die zuerst fehlenden Quelldateien sind nachgereicht, die Prüfung steht aus.

## Wiedereinstieg · Stand 01.01.2027 abends

1. **L07a:** Pull Request für `claude/l07a-integration` öffnen, drei Plattformen abwarten, übernehmen.
2. **Lokale KI und M05:** Auf `claude/prozesse-lokale-ki` zusammengeführt. Es fehlen die zentrale Dokumentation (Texte in `LOKALE-KI-FEHLER.md` und `M05B.md`), der vollständige lokale Lauf und der Pull Request.
3. **N03 bis N05:** `claude/n03-n05-release-integration`, ein Konflikt in `core/main.ts`. `processes.busy` vor einem Update prüfen, Oberflächentests mit `enterComposer` abgleichen.
4. **K12a:** `codex/k12-werkzeuge`, keine Textkonflikte.
5. **Danach:** Upgrade-Matrix mit Schema 10 durch Claude 2, Versionsnummer, Bereitschaftsbericht. Die Grenze P5 aus M05 entscheidet der Projektinhaber.
