---
titel: "Chronik von Claude-1"
typ: chronik
agent: Claude-1
chat: NEXUS 1
kennungen: [N01, M03, M04, M05, M06, J07, OB01, OB02]
status: laufend
von: 2026-12-28
bis: 2026-12-30
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-1]
---

# Chronik von Claude-1

Zurück zum [Index](INDEX.md). Zeiten in MEZ.

## Vorgeschichte aus Git, nicht aus diesem Chat

| Zeitraum | Inhalt | Beleg |
|---|---|---|
| 25.12. | Spezifikation und Architektur. Ziel ist eine lokale Arbeitsumgebung für mehrere KI-Agenten unter Windows und macOS, in der der Benutzer die letzte Entscheidung hat | [f324c3f](https://github.com/umutlocke/NEXUS/commit/f324c3f0c19a798164e8c91014b84d02d8cb845a) · [[Git-Verlauf/f324c3f0c19a]], [Zielbild](../../planung/PROJECT_SPEC.md) |
| 25.12. bis 27.12. | Phasen 2 bis 8 und Beta 1 bis 7: CLI-Adapter, Terminals, Chats, Board, Graph, Wissen, Pakete, Projekte | bis [427f21e](https://github.com/umutlocke/NEXUS/commit/427f21ee9a59df0153638ba9ae296bc2a37fd214) · [[Git-Verlauf/427f21ee9a59]] |
| 27.12. bis 28.12. | Git-Funktionen J01 bis J05 durch Freebuff, Korrekturen R1 bis R7, Dokumentation neu geordnet | bis [21de97c](https://github.com/umutlocke/NEXUS/commit/21de97c6ae91787c245f12899467fd830fb31455) · [[Git-Verlauf/21de97c6ae91]] |
| 28.12. | Workbench und Teambereich T1 bis T4b | bis [7736f94](https://github.com/umutlocke/NEXUS/commit/7736f94b2bbe138d664d9192a05ac393415a6bb1) · [[Git-Verlauf/7736f94b2bbe]] |

## 28.12.2026 · Freigabematrix und Rechte

| Zeit | Auftrag des Benutzers | Ergebnis | Commit |
|---|---|---|---|
| 12:53 | N01 auf eigenem Branch, ohne Codeänderung, ohne Modellaufrufe | Alle 15 Kriterien bewertet. Keine Freigabe für 1.0 empfohlen | [47bdb50](https://github.com/umutlocke/NEXUS/commit/47bdb50ae75ac36960c9f7f641d4f0b75daa5e37) · [[Git-Verlauf/47bdb50ae75a]] |
| 13:22 | Veralteten Test korrigieren | `smoke` wählt das Feld über seine Beschriftung | [f54082e](https://github.com/umutlocke/NEXUS/commit/f54082e0198496d9bfa536464223863622461f7e) · [[Git-Verlauf/f54082e01984]] |
| 13:33 | In `main` übernehmen, lokalen Ordner angleichen | Fast-forward. Vier fremde, ungesicherte Dateien blieben erhalten | [f54082e](https://github.com/umutlocke/NEXUS/commit/f54082e0198496d9bfa536464223863622461f7e) · [[Git-Verlauf/f54082e01984]] |
| 13:37 | Die vier Dateien prüfen, ergänzen, committen | Suche nach Codex aus dem Microsoft Store mit acht Tests | [340616d](https://github.com/umutlocke/NEXUS/commit/340616dffa6e1eec9465ba66315df5e7eaaf3ab3) · [[Git-Verlauf/340616dffa6e]] |
| 13:57 | Q3 | CLI-Fähigkeiten statt Version prüfen, Fehlerursachen nennen | [4a128b5](https://github.com/umutlocke/NEXUS/commit/4a128b592426f26b705c8ee9efb8ba64fe421c03) · [[Git-Verlauf/4a128b592426]] |
| 14:07 | S1 | Delegationsrecht wirkt, wirkungslose Rechte gekennzeichnet | [d89af87](https://github.com/umutlocke/NEXUS/commit/d89af8719476b4165e184e4c254d76cc4db598f9) · [[Git-Verlauf/d89af8719476]] |
| 14:25 | S2 | Codex startet ohne Shell- und Bildwerkzeug | [5b40ceb](https://github.com/umutlocke/NEXUS/commit/5b40cebc0c59f4fc95a01306d5a0bb89ccb4b202) · [[Git-Verlauf/5b40cebc0c59]] |
| 14:35 | S3: vor Aufträgen ohne Profil nachfragen | Ein Dialog je Auftrag, Ablehnen speichert nichts | [278a434](https://github.com/umutlocke/NEXUS/commit/278a434c8da790a696e6d9507316bae4be468d4c) · [[Git-Verlauf/278a434c8da7]] |
| 16:03 | Live-Prüfung mit sechs Modellaufrufen | Codex-Kontingent erschöpft. Der spätere Versuch endete ohne Ergebnis. A02 bleibt offen | keiner |

## 29.12.2026 · M03 bis M06

| Zeit | Auftrag | Ergebnis | Commit |
|---|---|---|---|
| 16:44 | M03 | Schemaversion und Migration in einer Transaktion | [9612f0d](https://github.com/umutlocke/NEXUS/commit/9612f0d8248028c31da821a17817f07cf2a453a1) · [[Git-Verlauf/9612f0d82480]] |
| | | Profil sichern, prüfen, getrennt wiederherstellen | [474c7d2](https://github.com/umutlocke/NEXUS/commit/474c7d2bc95233b17639913c8d5c3182d71f65b0) · [[Git-Verlauf/474c7d2bc952]] |
| | | Bedienung in der App | [b94a94f](https://github.com/umutlocke/NEXUS/commit/b94a94f7c1bf2f2dadc6a828ec06dce2b4dabeff) · [[Git-Verlauf/b94a94f7c1bf]] |
| 17:32 | M04 | API-Schlüssel im Systemspeicher | [af55618](https://github.com/umutlocke/NEXUS/commit/af5561804a815eb058f7697b7354390c38ea8717) · [[Git-Verlauf/af5561804a81]] |
| | | Aufbewahrung, Löschung, Exportregeln | [72ec82b](https://github.com/umutlocke/NEXUS/commit/72ec82b91412e4dd7021ee6d25591fb25c0a61a1) · [[Git-Verlauf/72ec82b91412]] |
| 17:34 | Abzweigung | NEXUS 2 übernimmt M08a, siehe [Forks](FORKS.md) | |
| 17:54 | M05 | Globaler Notstopp | [973d799](https://github.com/umutlocke/NEXUS/commit/973d79916e3191744d2fe2309242de5b7526cc62) · [[Git-Verlauf/973d79916e31]] |
| 18:44 | M06 | Schutz vor manipulierten Inhalten | [30a831e](https://github.com/umutlocke/NEXUS/commit/30a831ec7e5c3ad2028deb1a14144244e197d3ac) · [[Git-Verlauf/30a831ec7e5c]] |
| 19:01 | Abzweigung | NEXUS 3 beginnt mit eigenem Auftrag zu den Fehlern in GitHub Actions | |
| 19:17 | Testzeitlimits NEXUS 3 überlassen, M06 abschließen | Übergabe dokumentiert | [b829de9](https://github.com/umutlocke/NEXUS/commit/b829de9c5fa3f20b55afc6a4ccb08121cc67c904) · [[Git-Verlauf/b829de9c5fa3]] |

## 29.12.2026 · Integration

| Zeit | Ereignis | Commit |
|---|---|---|
| 21:06 | Auftrag zur vorübergehenden Integrationsverantwortung: Bestand, Zusammenführung, sechs Agenten, Bericht | |
| 21:22 | J07 mit M06 vereint, drei Lücken im Push geschlossen | [0e35539](https://github.com/umutlocke/NEXUS/commit/0e355397470cdf1695f042819d1d692b3a234704) · [[Git-Verlauf/0e355397470c]] |
| 21:26 | Regeln, Branch-Strategie, Koordination, sechs Aufträge | [b2b619d](https://github.com/umutlocke/NEXUS/commit/b2b619d8b4ae32eb95482ab9c70b87f6996c4fa6) · [[Git-Verlauf/b2b619d8b4ae]] |
| 21:40 | Prüfergebnisse und Freigabematrix | [431a6d1](https://github.com/umutlocke/NEXUS/commit/431a6d1796d02bd460f2307b44d7187dc631d657) · [[Git-Verlauf/431a6d1796d0]] |
| 21:41 | Auftrag ergänzt: `codex/obsidian` einbeziehen | [0f908d6](https://github.com/umutlocke/NEXUS/commit/0f908d669031d4c05e9e2d650d47382dcc9ead90) · [[Git-Verlauf/0f908d669031]] |
| 22:00 | Obsidian integriert, drei Lücken geschlossen, OB01 bis OB09 angelegt | [4cf06a8](https://github.com/umutlocke/NEXUS/commit/4cf06a8e0012698bfde84c82b71e02b7c42addd8) · [[Git-Verlauf/4cf06a8e0012]] |
| 22:01 | Pull Request 2 wurde vom Benutzer geöffnet | |
| 22:03 | Automatischer Abgleich `codex/obsidian-sync` integriert | [60802b4](https://github.com/umutlocke/NEXUS/commit/60802b4b3dc077ee26f2d460a1b84bc289c3b89b) · [[Git-Verlauf/60802b4b3dc0]] |
| 22:19 | Windows und macOS x64 bestanden, macOS arm64 ohne Rechner von GitHub | |
| 22:22 | Wiederholung auf Wunsch des Benutzers, erneut kein Rechner | |
| 22:38 | Benutzer gibt die Übernahme ohne macOS arm64 frei, Bericht ergänzt | [b6de230](https://github.com/umutlocke/NEXUS/commit/b6de23021320792d9cd50796d1d3e87b61957a09) · [[Git-Verlauf/b6de23021320]] |
| 22:39 | Pull Request 2 in `main`, Tag `basis-2026-12-29`, sechs Branches, vier Arbeitsordner | [1b2f06a](https://github.com/umutlocke/NEXUS/commit/1b2f06a08466865d04d24885e10e315c9e15215f) · [[Git-Verlauf/1b2f06a08466]] |
| 22:43 | Obsidian-Vault mit dem neuen Hauptstand ergänzt | |
| 22:44 | Auftrag zu dieser Wissensdokumentation | |

## 29. bis 30.12.2026 · M07

| Datum | Ereignis | Commit |
|---|---|---|
| 29.12. | Auftrag zur zentralen Ressourcensteuerung, Stand und Schnittstellen geprüft | |
| 29.12. | Warteschlange, gemeinsame Grenzen, Reservierung | [4124ecc](https://github.com/umutlocke/NEXUS/commit/4124ecccf79c4f109d5c1f93509d93a3fcc389e1) · [[Git-Verlauf/4124ecccf79c]] |
| 30.12. | Chat, Board und Direktauftrag angebunden, Wiederaufnahme | [deea436](https://github.com/umutlocke/NEXUS/commit/deea436b5a4c1ef0e63cc8d2e49031ff5da177b6) · [[Git-Verlauf/deea436b5a4c]] |
| 30.12. | Bedienfeld, Test mit beendetem Prozess und Notstopp | [60ed0b6](https://github.com/umutlocke/NEXUS/commit/60ed0b66f959acb21efdf7cd1bbcdfbe11756b91) · [[Git-Verlauf/60ed0b66f959]] |
| 30.12. | Vergleich mit dem Ausgangsstand: Zeitlimits der Git-Tests treten auch ohne M07 auf | [1b2f06a](https://github.com/umutlocke/NEXUS/commit/1b2f06a08466865d04d24885e10e315c9e15215f) · [[Git-Verlauf/1b2f06a08466]] |
| 30.12. | Probeweise Zusammenführung mit K03, L01, M08, J07 und J08, nichts davon übernommen | |

## 30.12.2026 · Zweite Gesamtintegration

| Ereignis | Commit |
|---|---|
| Auftrag zur zweiten Integration, Bestand aller Branches und Übergaben | |
| J07-Tests und K03 zusammengeführt | [45d6718](https://github.com/umutlocke/NEXUS/commit/45d6718d78355ccc99183e356300c1048572dc6c) · [[Git-Verlauf/45d6718d7835]] |
| Etappe 1 dokumentiert, Pull Request 3 geöffnet | [e825c09](https://github.com/umutlocke/NEXUS/commit/e825c095f68e21d3f52b8d47785750f1d669d703) · [[Git-Verlauf/e825c095f68e]] |
| Chatarchiv und Agentenverläufe | [66d3404](https://github.com/umutlocke/NEXUS/commit/66d3404e551d51f045016f948e4ec2331c88dccc) · [[Git-Verlauf/66d3404e551d]] |
| M07 und L01 vereint, Sperren in der Oberfläche entfernt | [d1b39cf](https://github.com/umutlocke/NEXUS/commit/d1b39cf59ea0324afb06e7279322d8ec1c3c9573) · [[Git-Verlauf/d1b39cf59ea0]] |
| Test für die Rückfrage vor dem Fortsetzen ergänzt | [4c41117](https://github.com/umutlocke/NEXUS/commit/4c41117e4bf1bea1a25c49ceeaa2cd52d6567f2d) · [[Git-Verlauf/4c41117e4bf1]] |
| J09 geprüft, drei Lücken geschlossen, unter Windows getestet | [836aec7](https://github.com/umutlocke/NEXUS/commit/836aec7a9bb453236721cf375be471253aa67742) · [[Git-Verlauf/836aec7a9bb4]] |
| Etappe 1 nach Freigabe in `main`, K03 damit verfügbar | [005cf40](https://github.com/umutlocke/NEXUS/commit/005cf409b933f242bfc3c0ef169673e1543be88f) · [[Git-Verlauf/005cf409b933]] |
| Etappen 2 und 3 nach Freigabe in `main` | [6a5b953](https://github.com/umutlocke/NEXUS/commit/6a5b953edea8bfca0c6863a81332ae8e6b984ebf) · [[Git-Verlauf/6a5b953edea8]] |
| Etappe 4 mit J09 nach Freigabe in `main` | [b00cfc5](https://github.com/umutlocke/NEXUS/commit/b00cfc5675f9ff905bdd5834b3d9b7e8307ef0d2) · [[Git-Verlauf/b00cfc5675f9]] |
| J10 geprüft, zwei Lücken und die Reiterzeile korrigiert | [2fd003b](https://github.com/umutlocke/NEXUS/commit/2fd003b76e06aaf3f67de8336e43d5e7b747fada) · [[Git-Verlauf/2fd003b76e06]] |
| K04 nach Freigabe in `main`, K05 kann beginnen | [38862a0](https://github.com/umutlocke/NEXUS/commit/38862a0fc8079edeab88a29a5578985299ba8525) · [[Git-Verlauf/38862a0fc807]] |
| Löschtest beschleunigt, erste vollständig grüne Prüfung auf drei Plattformen | [0f72318](https://github.com/umutlocke/NEXUS/commit/0f723186a6a4a1fdd55ab4b3685d9f6492154b83) · [[Git-Verlauf/0f723186a6a4]] |
| Etappe 5 mit J10 nach Freigabe in `main` | [9608e8c](https://github.com/umutlocke/NEXUS/commit/9608e8c30c6bbda833ef2647b6ff3751b9ee3088) · [[Git-Verlauf/9608e8c30c6b]] |
| L03 und L11 zusammengeführt, wirkungslose Wartestellen gefunden und ersetzt | [85f2419](https://github.com/umutlocke/NEXUS/commit/85f24198b0d73b548351aff0dce87352a8027338) · [[Git-Verlauf/85f24198b0d7]] |
| Etappe 6 nach grüner Prüfung in `main` | [437b871](https://github.com/umutlocke/NEXUS/commit/437b871e69a1e217993143ce9849637cebadbccb) · [[Git-Verlauf/437b871e69a1]] |
| K05 geprüft, Tests für Zielwechsel und wartende Aufträge ergänzt | [14e700e](https://github.com/umutlocke/NEXUS/commit/14e700ecc56c984f2ffc717c55d5cd3c16e3baa1) · [[Git-Verlauf/14e700ecc56c]] |
| Etappe 7 im zweiten Anlauf auf drei Plattformen grün in `main` | [6ef8df2](https://github.com/umutlocke/NEXUS/commit/6ef8df2984c9831c04b130f779a2e6e998a07d55) · [[Git-Verlauf/6ef8df2984c9]] |
| Tests an der Zeitgrenze beschleunigt, Abbruch eines Klons bei Windows-Störung behoben | [bdb5490](https://github.com/umutlocke/NEXUS/commit/bdb54909767b6332c83e31ca201a1ee5e38b36d9) · [[Git-Verlauf/bdb54909767b]] |
| Testdaten auf GitHub auf das schnelle Laufwerk gelegt, Reihenfolge der offenen Branches festgelegt | [7a0d6a8](https://github.com/umutlocke/NEXUS/commit/7a0d6a8941fdfebc0699f094475c4a8c24b90fed) · [[Git-Verlauf/7a0d6a8941fd]] |
| Aufräumen von Git im Hintergrund als Fehlerquelle gefunden und in Tests abgeschaltet | [34c59d8](https://github.com/umutlocke/NEXUS/commit/34c59d8f3cd495cde011eeffbcfa8c102b07c8b4) · [[Git-Verlauf/34c59d8f3cd4]] |
| Schnellere Tests nach grüner Prüfung in `main` | [74a51f6](https://github.com/umutlocke/NEXUS/commit/74a51f6d1aa3aa0365713f795b19a98fa7593e9d) · [[Git-Verlauf/74a51f6d1aa3]] |
| K06 und K07 zusammengeführt, Notstopp und Obsidian-Notizen bei gemischten Reviews geprüft | [5e41572](https://github.com/umutlocke/NEXUS/commit/5e415729a4f16af91f3f3b3fee1c74758cbd8fe7) · [[Git-Verlauf/5e415729a4f1]] |
| Etappe 8 mit K06 und K07 nach grüner Prüfung in `main` | [3b697b3](https://github.com/umutlocke/NEXUS/commit/3b697b379ad7914dd912fcb14966c77c8ebb86a9) · [[Git-Verlauf/3b697b379ad7]] |
| K08 und K09 zusammengeführt, zwei Lücken beim Ausfallprofil behoben | [c0561f0](https://github.com/umutlocke/NEXUS/commit/c0561f06d750bc2ac28186f1f2eef6e28a4374f4) · [[Git-Verlauf/c0561f06d750]] |
| Etappe 9 mit K08 und K09 nach grüner Prüfung in `main` | [0e5f1da](https://github.com/umutlocke/NEXUS/commit/0e5f1da3d9dbd0e4c0a6f2dea5249c2218216bc0) · [[Git-Verlauf/0e5f1da3d9db]] |
| Lokales Routing mit Modellkennungen und Zeitlimits zusammengeführt | [6c13633](https://github.com/umutlocke/NEXUS/commit/6c13633df4468d7e062fcc4ac59668addfc3326e) · [[Git-Verlauf/6c13633df446]] |
| Etappe 10 mit lokalen Modellen nach grüner Prüfung in `main` | [d9fe926](https://github.com/umutlocke/NEXUS/commit/d9fe926a45c055a83db05bf24bd9d5f34b640526) · [[Git-Verlauf/d9fe926a45c0]] |
| M08 mit K07 im Graph zusammengeführt | [9dec3ab](https://github.com/umutlocke/NEXUS/commit/9dec3ab6068c340eabc0227fa2ac469a0e59bc2f) · [[Git-Verlauf/9dec3ab6068c]] |
| Etappe 11 mit M08 nach grüner Prüfung in `main` | [34a7ed8](https://github.com/umutlocke/NEXUS/commit/34a7ed8a988f22c2e047249cba229fa846f1e519) · [[Git-Verlauf/34a7ed8a988f]] |
| L05a nach M08 zusammengeführt, Darstellung ohne HTML geprüft | [f8c9218](https://github.com/umutlocke/NEXUS/commit/f8c92189b3f8890aac94c658482978186772e7f6) · [[Git-Verlauf/f8c92189b3f8]] |
| Etappe 12 mit L05a nach grüner Prüfung in `main` | [518fab5](https://github.com/umutlocke/NEXUS/commit/518fab544b6f1e8964e7c8824567657aa5596f83) · [[Git-Verlauf/518fab544b6f]] |
| Beta-Upgrade und K09c zusammengeführt, Schema 9 vergeben | [484c3f4](https://github.com/umutlocke/NEXUS/commit/484c3f46f237a5d0c6ac8487f0dfe5a328bbf554) · [[Git-Verlauf/484c3f46f237]] |
| Etappe 13 mit Beta-Upgrade und K09c nach grüner Prüfung in `main` | [751d0c0](https://github.com/umutlocke/NEXUS/commit/751d0c0c8520a2156942c1b2b75a32ce8e9ea3b2) · [[Git-Verlauf/751d0c0c8520]] |
| L05b zusammengeführt, Rechte bei Zitaten geprüft | [476b428](https://github.com/umutlocke/NEXUS/commit/476b4288c14cc604ef7d4588308c618a6635f263) · [[Git-Verlauf/476b4288c14c]] |
| Etappe 14 mit L05b nach bestandener Matrix und grüner Prüfung in `main` | [202e7b2](https://github.com/umutlocke/NEXUS/commit/202e7b229778a3cb1c42a94b860448caa0e27a74) · [[Git-Verlauf/202e7b229778]] |
| J11c mit K10, K11 und OB03 zusammengeführt, Schema 10, fünf Fehler behoben | [9cb9e57](https://github.com/umutlocke/NEXUS/commit/9cb9e57b1712d017f08151a449384c043b11ac38) · [[Git-Verlauf/9cb9e57b1712]] |
| Etappe 15 mit J11c, K10, K11 und OB03 nach grüner Prüfung in `main` | [144d061](https://github.com/umutlocke/NEXUS/commit/144d061acabb828f88a30f3b7b92994a921b8065) · [[Git-Verlauf/144d061acabb]] |
| J11d zusammengeführt, Absturzreste und Windows-Sperren abgefangen | [5b53d54](https://github.com/umutlocke/NEXUS/commit/5b53d5462581b189317ba33e6a12b674ab82846e) · [[Git-Verlauf/5b53d5462581]] |
| Etappe 16 mit J11d nach grüner Prüfung in `main` | [8b316c2](https://github.com/umutlocke/NEXUS/commit/8b316c2475333f0bc50c779234fbd583e6994a80) · [[Git-Verlauf/8b316c247533]] |
| L07a zusammengeführt, Terminalansicht in der App korrigiert | [2df82e3](https://github.com/umutlocke/NEXUS/commit/2df82e339d0491956be6d7018fa7214512fd7950) · [[Git-Verlauf/2df82e339d04]] |
| Rückfragen der Oberflächentests bleiben unsichtbar | [d31b92a](https://github.com/umutlocke/NEXUS/commit/d31b92af5fc8b47a04984012dc8004b3d4bea7b6) · [[Git-Verlauf/d31b92af5fc8]] |
| Etappe 17 mit L07a nach grüner Prüfung in `main` | [ea19156](https://github.com/umutlocke/NEXUS/commit/ea19156a4896ff053bb3ff8deb297a8f3ae2cc51) · [[Git-Verlauf/ea19156a4896]] |
| Lokale KI und M05b zusammengeführt, offene Fehlerantwort behoben | [9b55e41](https://github.com/umutlocke/NEXUS/commit/9b55e41dd7d3b3f804e501cd5078e66b6db01797) · [[Git-Verlauf/9b55e41dd7d3]] |
| Etappe 18 mit lokaler KI und M05b nach grüner Prüfung in `main` | [9d1b1fd](https://github.com/umutlocke/NEXUS/commit/9d1b1fd82cadd0e16e38be4133b09f2bf888583d) · [[Git-Verlauf/9d1b1fd82cad]] |
| N03 bis N05 und K12a zusammengeführt | [32fa15f](https://github.com/umutlocke/NEXUS/commit/32fa15fd6bfeb9731b32ffaf34f7e47b8d755d7d) · [[Git-Verlauf/32fa15fd6bfe]] |
| Etappe 19 mit N03 bis N05 und K12a nach grüner Prüfung in `main` | [aef8322](https://github.com/umutlocke/NEXUS/commit/aef83228a40d5d94da8a5c1c503d5410cd6f26c9) · [[Git-Verlauf/aef83228a40d]] |
