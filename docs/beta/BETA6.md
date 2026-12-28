# Beta 6 · Modellabstimmung im Aufgabenboard

## Einrichten

1. Unter **Agenten verwalten** aktive Profile mit Position für Bearbeitung und Prüfung einrichten. Für den Wechsel ein drittes Profil mit anderer Modellkennung oder anderem Anbieter vorsehen. Kontakt, Kontext und Review müssen zulässig sein. Für einen Modellwechsel braucht das Arbeitsprofil zusätzlich das Recht **Aufgaben delegieren**.
2. Unter **Aufgaben** eine Karte mit Akzeptanzkriterien und einem eigenen **Prüfprofil** anlegen. **Automatische Modellwahl** einschalten. **Nur lokal** gilt für alle Beteiligten. Onlineprofile nur nach bewusster Freigabe zulassen.
3. Arbeitsprofile auswählen und ihre Leistung selbst einstufen. Einfache Schritte bevorzugen sparsame Profile. Für eine höhere Denkstufe im selben Profil **Denkstufe anpassen** aktivieren, sofern unterstützt.
4. **Abstimmung vor Erhöhung** wählen. Ohne Abstimmung bleibt das bisherige Verhalten erhalten. **Nur Denkstufe** befragt das Prüfprofil vor einer Erhöhung. **Modellwechsel erlauben** bevorzugt bei einer Anfrage die nächste höhere verfügbare Leistungsklasse mit anderem Modell. Ohne passende Alternative bleibt die Erhöhung im selben Profil möglich. Ein fester Verantwortlicher schließt Modellwechsel aus.
5. Speichern und die Karte erneut öffnen. Die Vorschau nennt mögliche Empfänger und Aufrufe. Erst nach Prüfung starten. Für eine einzelne Aufgabe mit Abschlussprüfung und genehmigtem Wechsel werden vier Aufrufe benötigt. Ein niedrigeres Limit kann den Lauf pausieren.

## Ablauf und Grenzen

Nur eine begründete Anfrage des Arbeitsprofils löst die Abstimmung aus. Das Prüfprofil erhält Titel, Schritt, Kriterien, Kurzgrund und Ziel. Bei Zustimmung bearbeitet das angekündigte Profil den Schritt erneut mit Beschreibung, Kriterien und ausgewählten Skills. Die reguläre Abschlussprüfung sieht die fertigen Beiträge. Die endgültige Freigabe bleibt beim Menschen.

Bei Ablehnung, unlesbarer Stimme oder erneuter Anfrage wartet NEXUS auf Klärung. Die App akzeptiert keine frei erfundenen Empfänger. Nach einer Pause bleiben gespeicherte Entscheidungen bei unverändertem Plan erhalten. Unterbrochene Aufrufe können beim Fortsetzen erneut Kosten verursachen. Die Angaben zur Leistung stammen vom Nutzer. Kosten und tatsächliche Modellunterstützung sind vor dem Start zu prüfen.

Ohne Modellkontingent testen mit `npm run build` und danach `node tests/board-ui.mjs`. Der Test verwendet ein temporäres Profil und simulierte Antworten. Er prüft auch den Ergebnisautor und die vier Aufrufe. Freebuff bleibt eine manuelle Übergabe.
