import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge, TerminalEvent } from '../shared/api'
const api: Bridge = {
  saveTeam: (action) => ipcRenderer.invoke('save-team', action),
  shells: () => ipcRenderer.invoke('shells'),
  terminal: (action) => ipcRenderer.invoke('terminal', action),
  listen(fn) {
    const handler = (_: unknown, event: TerminalEvent) => fn(event)
    ipcRenderer.on('terminal-output', handler)
    return () => {
      ipcRenderer.off('terminal-output', handler)
    }
  },
  snapshot: () => ipcRenderer.invoke('snapshot'),
  refresh: () => ipcRenderer.invoke('refresh'),
  messages: (id) => ipcRenderer.invoke('messages', id),
  start: (input) => ipcRenderer.invoke('start', input),
  stop: () => ipcRenderer.invoke('stop'),
  subscribe(callback) {
    const handler = () => callback()
    ipcRenderer.on('changed', handler)
    return () => {
      ipcRenderer.off('changed', handler)
    }
  },
}
contextBridge.exposeInMainWorld('nexus', api)
