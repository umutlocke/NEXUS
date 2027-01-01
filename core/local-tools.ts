import type { History } from './history'
import { processes } from './processes'
import { local } from '../shared/models'
import { localTool, localTools, type LocalTool } from '../shared/local-tools'

// One instance per trusted project/agent session. No discovery from workspace files.
export class LocalTools {
  private readonly enabled = new Set<LocalTool>()
  constructor(
    private readonly history: Pick<History, 'team' | 'rights' | 'projects'>,
    private readonly project: string,
    private readonly agent: string,
  ) {}
  enable(name: LocalTool) {
    this.enabled.add(localTool.parse(name))
  }
  revoke() {
    this.enabled.clear()
  }
  call(name: unknown, input: unknown, signal: AbortSignal) {
    const started = performance.now()
    const key = localTool.parse(name)
    if (!this.enabled.has(key)) throw Error('Werkzeug gesperrt.')
    const spec = localTools[key]
    const check = () => {
      signal.throwIfAborted()
      processes.guard()
      if (performance.now() - started >= spec.timeoutMs)
        throw Error('Zeitlimit des Werkzeugs erreicht.')
    }
    check()
    const ref = { id: this.project, path: spec.input.parse(input).path }
    const roster = this.history.team.list()
    const actor = roster.agents.find((a) => a.id === this.agent && a.state === 'active')
    const role = roster.positions.find((r) => r.id === actor?.position)
    if (
      !actor ||
      !local(actor.provider) ||
      !role ||
      spec.rights.some((right) => this.history.rights.level(role, this.project, right) !== 'allow')
    )
      throw Error('Lokales Profil oder Freigabe fehlt.')
    check()
    const result =
      key === 'project.list'
        ? localTools[key].output.parse(this.history.projects.entries(ref))
        : this.stats(ref)
    // Synchronous filesystem calls cannot be interrupted. Never return late results.
    check()
    return result
  }
  private stats(ref: { id: string; path: string }) {
    const { text } = this.history.projects.source(ref)
    const lines = text.length ? text.split(/\r\n|\n|\r/).length - Number(/[\n\r]$/.test(text)) : 0
    return localTools['project.stats'].output.parse({
      lines,
      bytes: Buffer.byteLength(text, 'utf8'),
    })
  }
}
