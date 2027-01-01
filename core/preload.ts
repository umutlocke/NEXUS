import { contextBridge, ipcRenderer, webFrame } from 'electron'
import type { Bridge, TerminalEvent } from '../shared/api'
const api: Bridge = {
  notify: (kind) => ipcRenderer.invoke('notify', kind),
  // Stays in the page and needs no channel. Electron remembers the factor.
  scale(factor) {
    if (typeof factor === 'number' && factor >= 0.8 && factor <= 1.5) webFrame.setZoomFactor(factor)
    return webFrame.getZoomFactor()
  },
  teamConnect: (login) => ipcRenderer.invoke('team-connect', login),
  teamExchange: (command) => ipcRenderer.invoke('team-exchange', command),
  teamDisconnect: () => ipcRenderer.invoke('team-disconnect'),
  halt: () => ipcRenderer.invoke('halt'),
  releaseHalt: () => ipcRenderer.invoke('halt-release'),
  inspectProcesses: () => ipcRenderer.invoke('processes-inspect'),
  endLeftovers: () => ipcRenderer.invoke('processes-end'),
  previewRemoval: (days) => ipcRenderer.invoke('history-preview', days),
  removeHistory: (days) => ipcRenderer.invoke('history-remove', days),
  setCompatible: (config) => ipcRenderer.invoke('compatible-session', config),
  setAnthropic: (enabled) => ipcRenderer.invoke('anthropic-session', enabled),
  setOpenAI: (enabled) => ipcRenderer.invoke('openai-session', enabled),
  secretStates: () => ipcRenderer.invoke('secret-states'),
  saveSecret: (slot) => ipcRenderer.invoke('secret-save', slot),
  removeSecret: (slot) => ipcRenderer.invoke('secret-remove', slot),
  profileBackup: (action) => ipcRenderer.invoke('profile-backup', action),
  cloneRepo: (input) => ipcRenderer.invoke('clone-repo', input),
  cancelClone: () => ipcRenderer.invoke('cancel-clone'),
  pickCloneTarget: () => ipcRenderer.invoke('pick-clone-target'),
  gitStatus: (id) => ipcRenderer.invoke('git-status', id),
  gitDiff: (input) => ipcRenderer.invoke('git-diff', input),
  gitStage: (input) => ipcRenderer.invoke('git-stage', input),
  gitCommitPreview: (id) => ipcRenderer.invoke('git-commit-preview', id),
  gitCommit: (input) => ipcRenderer.invoke('git-commit', input),
  gitBranches: (id) => ipcRenderer.invoke('git-branches', id),
  gitCreateBranch: (input) => ipcRenderer.invoke('git-create-branch', input),
  gitSwitchBranch: (input) => ipcRenderer.invoke('git-switch-branch', input),
  gitSync: (id) => ipcRenderer.invoke('git-sync', id),
  gitFetch: (id) => ipcRenderer.invoke('git-fetch', id),
  gitPull: (id) => ipcRenderer.invoke('git-pull', id),
  gitPushPreview: (id) => ipcRenderer.invoke('git-push-preview', id),
  gitPush: (input) => ipcRenderer.invoke('git-push', input),
  worktreeList: (project) => ipcRenderer.invoke('worktree-list', project),
  worktreeCreate: (input) => ipcRenderer.invoke('worktree-create', input),
  worktreeCompare: (input) => ipcRenderer.invoke('worktree-compare', input),
  worktreeAdopt: (input) => ipcRenderer.invoke('worktree-adopt', input),
  worktreeRemovePreview: (input) => ipcRenderer.invoke('worktree-remove-preview', input),
  worktreeRemove: (input) => ipcRenderer.invoke('worktree-remove', input),
  projectRights: () => ipcRenderer.invoke('project-rights'),
  saveProjectRight: (input) => ipcRenderer.invoke('save-project-right', input),
  proposeFile: (input) => ipcRenderer.invoke('propose-file', input),
  permitProject: (id) => ipcRenderer.invoke('permit-project', id),
  writeSource: (input) => ipcRenderer.invoke('write-source', input),
  createSource: (input) => ipcRenderer.invoke('create-source', input),
  projects: () => ipcRenderer.invoke('projects'),
  pickProject: () => ipcRenderer.invoke('pick-project'),
  forgetProject: (id) => ipcRenderer.invoke('forget-project', id),
  entries: (ref) => ipcRenderer.invoke('entries', ref),
  source: (ref) => ipcRenderer.invoke('source', ref),
  manifestStatus: (id) => ipcRenderer.invoke('manifest-status', id),
  manifestExportPreview: (input) => ipcRenderer.invoke('manifest-export-preview', input),
  manifestExport: (input) => ipcRenderer.invoke('manifest-export', input),
  manifestImportPreview: (input) => ipcRenderer.invoke('manifest-import-preview', input),
  manifestImport: (input) => ipcRenderer.invoke('manifest-import', input),
  exchangeInventory: () => ipcRenderer.invoke('exchange-inventory'),
  exchangeExport: (input) => ipcRenderer.invoke('exchange-export', input),
  exchangeImportPreview: (input) => ipcRenderer.invoke('exchange-import-preview', input),
  exchangeImportApply: (input) => ipcRenderer.invoke('exchange-import-apply', input),
  importNotes: (text) => ipcRenderer.invoke('import-notes', text),
  exportNotes: (refs) => ipcRenderer.invoke('export-notes', refs),
  notes: (input) => ipcRenderer.invoke('notes', input),
  readNote: (input) => ipcRenderer.invoke('read-note', input),
  editNote: (input) => ipcRenderer.invoke('edit-note', input),
  skillLibrary: () => ipcRenderer.invoke('skill-library'),
  skillRead: (input) => ipcRenderer.invoke('skill-read', input),
  skillSave: (input) => ipcRenderer.invoke('skill-save', input),
  skillDuplicate: (input) => ipcRenderer.invoke('skill-duplicate', input),
  skillStatus: (input) => ipcRenderer.invoke('skill-status', input),
  skillHistory: (input) => ipcRenderer.invoke('skill-history', input),
  skillRestore: (input) => ipcRenderer.invoke('skill-restore', input),
  skillExport: (input) => ipcRenderer.invoke('skill-export', input),
  skillImportPreview: (input) => ipcRenderer.invoke('skill-import-preview', input),
  skillImportApply: (input) => ipcRenderer.invoke('skill-import-apply', input),
  searchResults: (input) => ipcRenderer.invoke('search-results', input),
  bookmark: (input) => ipcRenderer.invoke('bookmark', input),
  assignProject: (input) => ipcRenderer.invoke('assign-project', input),
  rateCall: (r) => ipcRenderer.invoke('usage-rate', r),
  usageOverview: (q) => ipcRenderer.invoke('usage-overview', q),
  saveUsageRule: (r) => ipcRenderer.invoke('usage-save', r),
  geminiVersion: () => ipcRenderer.invoke('gemini-version'),
  dashboard: () => ipcRenderer.invoke('dashboard'),
  graph: () => ipcRenderer.invoke('graph'),
  queueAction: (action) => ipcRenderer.invoke('queue-action', action),
  resumeJob: (id) => ipcRenderer.invoke('resume-job', id),
  pauseTask: (id) => ipcRenderer.invoke('pause-task', id),
  decide: (data) => ipcRenderer.invoke('decision', data),
  runTask: (action) => ipcRenderer.invoke('run-task', action),
  taskCards: () => ipcRenderer.invoke('task-cards'),
  readTask: (id) => ipcRenderer.invoke('read-task', id),
  tasks: () => ipcRenderer.invoke('tasks'),
  saveTask: (data) => ipcRenderer.invoke('save-task', data),
  createRoom: (input) => ipcRenderer.invoke('create-room', input),
  readRoom: (id) => ipcRenderer.invoke('read-room', id),
  readWindow: (input) => ipcRenderer.invoke('read-window', input),
  manualChat: (input) => ipcRenderer.invoke('manual-chat', input),
  post: (input) => ipcRenderer.invoke('post', input),
  saveTeam: (action) => ipcRenderer.invoke('save-team', action),
  onboarding: (action) => ipcRenderer.invoke('onboarding', action),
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
  onPreview(callback) {
    const handler = (_: unknown, text: string) => callback(text)
    ipcRenderer.on('preview', handler)
    return () => {
      ipcRenderer.off('preview', handler)
    }
  },
  subscribe(callback) {
    const handler = () => callback()
    ipcRenderer.on('changed', handler)
    return () => {
      ipcRenderer.off('changed', handler)
    }
  },
}
contextBridge.exposeInMainWorld('nexus', api)
