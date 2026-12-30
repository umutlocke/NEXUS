/** Only for desk-ui.mjs. Shows the workspace without touching ui/app.tsx. */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { Snapshot } from '../shared/api'
import { ConsolePanel } from '../ui/console'
import { Desk, Slot } from '../ui/desk'
import { EmergencyBar } from '../ui/emergency'
import { TeamEditor } from '../ui/team'
import { Workspace } from '../ui/workspace'
import '../ui/style.css'
import '../ui/workbench.css'

function App() {
  const [data, set] = useState<Snapshot>()
  const [page, visit] = useState('desk')
  const [dialog, show] = useState('')
  const [shell, showShell] = useState(false)
  const [host] = useState(() => document.createElement('div'))
  useEffect(() => {
    const load = () => void window.nexus.snapshot().then(set)
    load()
    return window.nexus.subscribe(load)
  }, [])
  if (!data) return null
  const desk = page === 'desk'
  return (
    <div className={'shell ' + (localStorage.theme === 'light' ? 'light' : '')}>
      {dialog === 'team' && (
        <TeamEditor team={data.team} providers={data.providers} close={() => show('')} />
      )}
      {dialog === 'projects' && <Workspace data={data} close={() => show('')} />}
      <main>
        <header>
          <button onClick={() => visit(desk ? 'home' : 'desk')}>Seite wechseln</button>
          <b id="page">{page}</b>
        </header>
        <EmergencyBar state={data.emergency} />
        <Desk
          data={data}
          hidden={!desk}
          terminal={host}
          showTerminal={showShell}
          editing={dialog === 'projects'}
          openRun={(id) => visit('run ' + id)}
          compose={() => visit('home')}
          manage={() => show('team')}
          projects={() => show('projects')}
          share={() => {}}
        />
        {!desk && <Slot node={host} />}
        {createPortal(<ConsolePanel visible={desk ? shell : true} />, host)}
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
