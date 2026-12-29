---
titel: "Ursprung der Abzweigung"
typ: ursprung
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: [M04b, M05, J06]
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-3]
---

# Ursprung der Abzweigung

| | |
|---|---|
| Name | Claude 3, Chat „NEXUS 3“ |
| Plattform | Claude Code in der Claude-Desktop-App unter Windows, Modell Claude Opus 5.6 |
| Hauptchat | NEXUS 1 (Claude 1), im Vault [[NEXUS-Chats/Claude-32db231e-c2d]] |
| Eigener Chat | im Vault [[NEXUS-Chats/Claude-2bc9141f-420]] |
| Abzweigung | 29.12.2026, 19:01 Uhr |
| Anlass | Fehlgeschlagener Actions-Lauf 18 sollte untersucht werden, während NEXUS 1 an M06 arbeitete |
| Übernommener Stand | [[Git-Verlauf/973d79916e31]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/973d79916e3191744d2fe2309242de5b7526cc62)) (M05 · Globaler Notstopp) |

## Gemeinsame Vorgeschichte

Bis zur Abzweigung ist der Verlauf mit NEXUS 1 identisch und gehört zu dessen Dokumentation. Er umfasst N01, die Korrekturen S1 und S2, die Live-Prüfung sowie M03 bis M05 und den Beginn von M06. Nachlesbar ist er hier:

- [Umsetzung](../../entwicklung/UMSETZUNG.md) und [Übergabe](../../entwicklung/HANDOVER.md) mit Einträgen je Kennung
- [Freigabematrix](../../reviews/FREIGABEMATRIX.md)
- [Integrationsbericht vom 29.12.2026](../../reviews/INTEGRATION-2026-12-29.md)
- [Auftrag Claude 1](../../ki-agenten/AUFTRAG-CLAUDE-1.md)

NEXUS 1 dokumentiert den Hauptchat in [Claude-1](../Claude-1/INDEX.md), die zweite Abzweigung steht in [Claude-2](../Claude-2/INDEX.md). Beide Ordner entstehen zeitgleich auf anderen Branches. Die Links funktionieren erst, wenn alle Branches in `main` sind. Die Chatnotizen unter `NEXUS-Chats` gibt es nur im lokalen Vault, nicht auf GitHub.

## Ursprünglicher Auftrag

Zeitüberschreitung in `tests/retention.test.ts` aus Lauf 18 klären: Ursache, tatsächliche Wirkung der Löschung, Dateisperren, Reproduzierbarkeit. Sicherheitsprüfungen durften nicht schwächer und Zeitlimits nicht pauschal höher werden.

## Branches

| Zeitraum | Branch | Ausgangspunkt |
|---|---|---|
| M04b | lokal `claude/ci-loeschtest`, direkt nach `main` veröffentlicht | [[Git-Verlauf/973d79916e31]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/973d79916e3191744d2fe2309242de5b7526cc62)) |
| M05 und J06 | `claude/ci-fixes-19` | [[Git-Verlauf/44c9e1e80189]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/44c9e1e80189d0bb72d8074960eb1a028dcafd3d)) |
| J07 | `claude/j07-testlaufzeit` | [[Git-Verlauf/1b2f06a08466]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/1b2f06a08466865d04d24885e10e315c9e15215f)) |
| Ab der Integration | `claude/l01-oberflaeche`, enthält auch diese Dokumentation | [[Git-Verlauf/1b2f06a08466]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/1b2f06a08466865d04d24885e10e315c9e15215f)) |

Der Push von M04b nach `main` entsprach den damaligen Regeln und dem Auftrag. Seit der [Branch-Strategie](../../entwicklung/BRANCH-STRATEGIE.md) vom selben Abend pusht Claude 3 nur auf den eigenen Aufgabenbranch.

## Abhängigkeiten zu anderen Agenten

| Agent | Berührung |
|---|---|
| Claude 1 (NEXUS 1) | M06 erhöhte die Zeitlimits in drei Git-Testdateien und übergab sie an Claude 3, siehe [Übergabe](Uebergaben/NEXUS-1-M06.md) |
| Freebuff | J07 änderte dieselbe Stelle der Prozesserkennung, siehe [Übergabe](Uebergaben/FREEBUFF-J07.md) |
| Claude 2 (NEXUS 2) | D1b wurde beim Zusammenführen übernommen, Überschneidung nur in Dokumenten |
| J08 | Kein Branch auf GitHub, daher kein Abgleich möglich |

## Fehlender Kontext

- Der Anlass steht so nicht ausdrücklich im Verlauf. Er ergibt sich aus der ersten Nachricht nach der Abzweigung.
- Teile des eigenen Verlaufs liegen nur als Zusammenfassung vor. Zeiten und Commits stammen aus Git, Messwerte aus den Berichten in [UMSETZUNG.md](../../entwicklung/UMSETZUNG.md).
