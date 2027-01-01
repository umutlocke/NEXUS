import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { KeyList } from './settings'

type Page =
  | 'home'
  | 'dash'
  | 'chats'
  | 'board'
  | 'graph'
  | 'library'
  | 'results'
  | 'setup'
  | 'desk'
  | 'settings'
/** Purpose first, then the steps in the order somebody needs them. */
const topics: Record<Page, { title: string; what: string; steps: string[] }> = {
  home: {
    title: 'Neuer Auftrag',
    what: 'Ein Auftrag ist eine einzelne Frage oder Aufgabe an ein KI-Modell. Beim Review prüft ein zweites Modell den Entwurf.',
    steps: [
      'Anbieter wählen. Rechts unter „Startprüfung“ steht, ob er bereit ist.',
      'Ziel und gewünschtes Ergebnis beschreiben.',
      'Senden. Ist das nicht möglich, nennt die Startprüfung den Grund.',
      'Ergebnis lesen und bei Bedarf eine Folgefrage stellen.',
    ],
  },
  desk: {
    title: 'Arbeitsoberfläche',
    what: 'Mitarbeiter, Chats, Projekte und Aufgaben liegen hier als Tabs nebeneinander.',
    steps: [
      'Links einen Mitarbeiter, Chat oder ein Projekt anklicken. Mit Umschalt öffnet es daneben.',
      'Unter „Layout“ eine fertige Aufteilung wählen, zum Beispiel zwei Mitarbeiter und Chat.',
      'Rechts offene Entscheidungen prüfen und freigeben.',
      'Unten Terminal, Fehler und laufende Aufträge ansehen.',
    ],
  },
  dash: {
    title: 'Leitstand',
    what: 'Der Leitstand zeigt, was läuft, was wartet und wie viel verbraucht wurde.',
    steps: [
      'Oben nach Zustand filtern und eine Aufgabe öffnen.',
      'Unter „Verbrauch & Grenzen“ Obergrenzen festlegen.',
      'Unter „Warteschlange“ Aufträge anhalten, fortsetzen oder stoppen.',
    ],
  },
  board: {
    title: 'Aufgaben',
    what: 'Eine Aufgabe hat Ziel, Kriterien und Zuständige. Abgeschlossen ist sie erst mit deiner Freigabe.',
    steps: [
      'Neue Aufgabe anlegen und prüfbare Kriterien eintragen.',
      'Zuständigen Mitarbeiter wählen und starten.',
      'Ergebnis mit den Kriterien vergleichen und entscheiden.',
    ],
  },
  chats: {
    title: 'Chats',
    what: 'Hier schreibst du mit einem Mitarbeiter oder einer Gruppe.',
    steps: [
      'Chat wählen oder neu anlegen.',
      'Empfänger prüfen. Unter dem Eingabefeld steht, wohin die Nachricht geht.',
      'Mit „Antworten“ geht eine frühere Nachricht als Kontext mit.',
    ],
  },
  results: {
    title: 'Ergebnisse',
    what: 'Alle Antworten, Aufgaben und Wissenseinträge an einem Ort.',
    steps: [
      'Suchen oder nach Projekt, Quelle und Zeitraum filtern.',
      'Mit dem Stern merken. Gemerktes bleibt beim Aufräumen erhalten.',
      'Einem Projekt zuordnen.',
    ],
  },
  library: {
    title: 'Wissen',
    what: 'Wiederverwendbare Fakten und Entscheidungen. Mitarbeiter lesen nur, was du freigibst.',
    steps: [
      'Eintrag anlegen oder importieren.',
      'Festlegen, wer ihn verwenden darf.',
      'Beim nächsten Auftrag als Kontext auswählen.',
    ],
  },
  graph: {
    title: 'Graph',
    what: 'Der Graph zeigt, wie Mitarbeiter, Chats, Aufgaben und Wissen zusammenhängen.',
    steps: ['Punkt anklicken oder suchen.', 'Von dort den Eintrag öffnen.'],
  },
  setup: {
    title: 'Einrichtung',
    what: 'Die Einrichtung führt dich zu einem einsatzbereiten Team. Du kannst sie jederzeit unterbrechen.',
    steps: [
      'Vorlage und Anbieter wählen.',
      'Vorschau prüfen und anlegen.',
      'Den ersten Auftrag starten.',
    ],
  },
  settings: {
    title: 'Einstellungen',
    what: 'Alle Einstellungen nach Themen. Änderungen am Erscheinungsbild gelten sofort.',
    steps: ['Links ein Thema wählen.', 'Einzelne Einstellungen findet auch die Suche.'],
  },
}
export function Help({ page, close }: { page: Page; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    // Escape returns the focus to the trigger by itself. A click or Enter on the close
    // button removes the dialog instead of closing it, so the focus is set back here.
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    ref.current?.showModal()
    return () => {
      if (trigger?.isConnected) trigger.focus()
    }
  }, [])
  const { title, what, steps } = topics[page]
  return (
    <dialog ref={ref} className="finder help" aria-label="Hilfe" onClose={close}>
      <div className="helpTop">
        <h2>{title}</h2>
        <button title="Hilfe schließen" onClick={close}>
          <X />
        </button>
      </div>
      <div className="helpBody" tabIndex={0} role="region" aria-label="Hilfetext">
        <p>{what}</p>
        <ol>
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <h3>Tastenkombinationen</h3>
        <KeyList />
      </div>
    </dialog>
  )
}
