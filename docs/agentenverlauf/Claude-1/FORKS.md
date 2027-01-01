---
titel: "Forks des Hauptchats NEXUS 1"
typ: forks
agent: Claude-1
chat: NEXUS 1
kennungen: [M08, D1, J06]
status: laufend
von: 2026-12-28
bis: 2026-12-29
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-1]
---

# Forks des Hauptchats NEXUS 1

Zurück zum [Index](INDEX.md). Die Forks teilen die Vorgeschichte dieses Chats bis zur Abzweigung. Ermittelt aus den gemeinsamen Einträgen der lokalen Sitzungsprotokolle.

| Chat | Letzter gemeinsamer Eintrag | Erster eigener Auftrag | Zuständigkeit | Branch |
|---|---|---|---|---|
| NEXUS 1 | | 28.12., 12:53 | Freigabematrix, M03 bis M06, Integration | wechselnd, zuletzt `integration/2026-12-29` |
| NEXUS 2 | 29.12., 17:34 | 29.12., 17:35 | M08a und D1 | `claude/m08a-stabilitaet`, nur lokal |
| NEXUS 3 | 29.12., 18:54 | 29.12., 19:01 | Fehler in GitHub Actions, Testzeitlimits | `claude/ci-fixes-19` |
| Seitenchat, archiviert | 29.12., 22:01 | 29.12., 22:02 | Kurze Rückfrage zu den Pull Requests, keine Commits bekannt | keiner |

## NEXUS 2

**Anlass:** Stabilitäts- und Belastungstests als erste Teilphase von M08, während NEXUS 1 an M04 arbeitete. Danach auf Wunsch des Benutzers die Verzögerung in langen Chats.

**Ergebnis laut Commits und Bericht des Forks:** Belastungstests und Stabilitätsbericht [c342643](https://github.com/umutlocke/NEXUS/commit/c342643571260d674648cf3c39afe2465fc45b41) · [[Git-Verlauf/c34264357126]], [7889220](https://github.com/umutlocke/NEXUS/commit/7889220c3e7bf3c2e210ce886454aba0cf91816d) · [[Git-Verlauf/7889220c3e7b]]. Chatverlauf in Ausschnitten [957e816](https://github.com/umutlocke/NEXUS/commit/957e81669d5f2e2270d376b0b8f1ea6884b070cc) · [[Git-Verlauf/957e81669d5f]], [85fa43f](https://github.com/umutlocke/NEXUS/commit/85fa43fcd22476f01b6f2bdc682b2c85906d8a71) · [[Git-Verlauf/85fa43fcd224]], Messwerte [4828aea](https://github.com/umutlocke/NEXUS/commit/4828aea7a40c6dff2a115ed201367361415600d8) · [[Git-Verlauf/4828aea7a40c]]. Lange Chats öffnen danach in rund 30 ms.

**Berührung:** M05 wurde vor der Veröffentlichung mit M08a und D1a zusammengeführt und erneut geprüft.

## NEXUS 3

**Anlass:** Fehlgeschlagener Löschtest in GitHub Actions, danach zwei weitere Fehler aus Lauf 19.

**Ergebnis:** Löschtest [44c9e1e](https://github.com/umutlocke/NEXUS/commit/44c9e1e80189d0bb72d8074960eb1a028dcafd3d) · [[Git-Verlauf/44c9e1e80189]], Prozesserkennung auf macOS [9337191](https://github.com/umutlocke/NEXUS/commit/93371912fb3653517443bdc56d5bb4dc9b18e2e2) · [[Git-Verlauf/93371912fb36]], schnellere Git-Tests [a4b4b80](https://github.com/umutlocke/NEXUS/commit/a4b4b8093f6d56635d2c12f6dae8eb1242eb71f2) · [[Git-Verlauf/a4b4b8093f6d]], Zusammenführung mit M06 und D1b [a6beff3](https://github.com/umutlocke/NEXUS/commit/a6beff31e402cc774606d50a867ae53dd182dcac) · [[Git-Verlauf/a6beff31e402]], Abschluss [bf5146a](https://github.com/umutlocke/NEXUS/commit/bf5146af8158e6aae972c1904f8dc85769b4c696) · [[Git-Verlauf/bf5146af8158]].

**Berührung:** Beide Chats änderten dieselben Testdateien. Der Konflikt wurde über Nachrichten zwischen den Chats bemerkt und vom Benutzer entschieden, siehe [Übergabe](Uebergaben/NEXUS-3-TESTZEITLIMITS.md).

## Hinweise

- Die Forks haben einen eigenen Dokumentationsauftrag. Ihre Einzelheiten stehen hier bewusst nicht. Vorgesehen sind dafür `docs/agentenverlauf/Claude-2/` und `docs/agentenverlauf/Claude-3/`, jeweils auf dem Branch des Forks.
- Zeiten vor der Abzweigung gehören zu NEXUS 1, auch wenn sie in den Protokollen der Forks vorkommen.
- „Claude 1 bis 3“ in der [Koordination](../../ki-agenten/KOORDINATION.md) sind Rollen der neuen Entwicklungsrunde für M07, M08 und L01. Sie sind nicht mit NEXUS 1 bis 3 gleichzusetzen. Dieser Ordner heißt nach dem Hauptchat, nicht nach der Rolle für M07.
