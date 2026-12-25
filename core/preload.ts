import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge } from '../shared/api'
const api: Bridge = {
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
