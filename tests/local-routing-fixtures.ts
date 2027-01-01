import { vi } from 'vitest'
import { History } from '../core/history'
import { Providers } from '../core/providers'
import { TaskRunner } from '../core/runner'
import type { Invoke } from '../core/harness'
import type { Provider, Status } from '../shared/api'
import type { Runtime } from '../shared/skills'
import type { Form, Task } from '../shared/tasks'
import { plan } from '../shared/plan'
import { initialQueue } from '../shared/queue'
import { local, type Local, type Level } from '../shared/models'
import { ollamaLine, sseReply } from './local-models-helpers'

export type LocalCall = {
  provider: Local
  path: string
  method: string
  model?: string
  think?: unknown
  body?: any
  init: RequestInit
}

export type ExternalCall = {
  provider: 'codex' | 'claude'
  model?: string
  level?: Level
  prompt: string
}

export type ExternalAnswer = string | { text: string; tokens?: number; usd?: number }
export type ExternalHandler = (call: ExternalCall) => ExternalAnswer | Promise<ExternalAnswer>

export type ChatContext = {
  provider: Local
  model: string
  body: any
  init: RequestInit
  call: LocalCall
}
export type ChatHandler = (
  context: ChatContext,
) => Response | undefined | Promise<Response | undefined>

const ollamaInfo = (levels: unknown[]) => ({
  details: { format: 'gguf' },
  model_info: { architecture: 'test' },
  capabilities: ['completion'],
  thinking: { values: levels },
})

/** Programmable stand-ins for the two local HTTP services. No request leaves the process. */
export class SimulatedServices {
  readonly studio = new Set<string>()
  readonly ollama = new Map<string, { levels: unknown[] }>()
  readonly unreachable = { studio: false, ollama: false }
  readonly tokenCounts = new Map<string, number>()
  readonly calls: LocalCall[] = []
  chat?: ChatHandler

  install() {
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input))
      const provider: Local | undefined =
        url.origin === 'http://127.0.0.1:11434'
          ? 'ollama'
          : url.origin === 'http://127.0.0.1:1234'
            ? 'studio'
            : undefined
      if (!provider) throw Error('Fremder Ursprung im Simulationsdienst: ' + url.href)
      const body = init.body ? JSON.parse(String(init.body)) : undefined
      const call: LocalCall = {
        provider,
        path: url.pathname,
        method: init.method ?? 'GET',
        model: body?.model,
        think: body?.think,
        body,
        init,
      }
      this.calls.push(call)
      if (this.unreachable[provider]) throw new TypeError('fetch failed')
      if (provider === 'studio') {
        if (call.path === '/api/v1/models')
          return Response.json({
            models: [...this.studio].map((id) => ({
              type: 'llm',
              key: id,
              loaded_instances: [{ id }],
            })),
          })
        if (call.path === '/v1/chat/completions') {
          if (!this.studio.has(String(call.model)))
            return new Response('nicht geladen', { status: 404 })
          const custom = await this.chat?.({
            provider,
            model: String(call.model),
            body,
            init,
            call,
          })
          if (custom) return custom
          return new Response(
            sseReply('Antwort ' + call.model, this.tokenCounts.get(String(call.model)) ?? 7),
            { status: 200 },
          )
        }
      } else {
        if (call.path === '/api/tags')
          return Response.json({
            models: [...this.ollama.keys()].map((name) => ({ name, size: 10 })),
          })
        if (call.path === '/api/show') {
          const entry = this.ollama.get(String(call.model))
          if (!entry) return new Response('nicht gefunden', { status: 404 })
          return Response.json(ollamaInfo(entry.levels))
        }
        if (call.path === '/api/chat') {
          if (!this.ollama.has(String(call.model)))
            return new Response('nicht geladen', { status: 404 })
          const custom = await this.chat?.({
            provider,
            model: String(call.model),
            body,
            init,
            call,
          })
          if (custom) return custom
          const tokens = this.tokenCounts.get(String(call.model)) ?? 7
          return new Response(
            ollamaLine({ message: { role: 'assistant', content: 'Antwort ' + call.model } }) +
              ollamaLine({
                message: { content: '' },
                done: true,
                prompt_eval_count: Math.min(3, tokens),
                eval_count: Math.max(0, tokens - Math.min(3, tokens)),
              }),
            { status: 200 },
          )
        }
      }
      throw Error('Unerwarteter simulierter Pfad: ' + provider + ' ' + call.path)
    })
  }

  chatCalls(provider?: Local) {
    return this.calls
      .filter(
        (c) =>
          (c.provider === 'studio' && c.path === '/v1/chat/completions') ||
          (c.provider === 'ollama' && c.path === '/api/chat'),
      )
      .filter((c) => !provider || c.provider === provider)
  }

  resetCalls() {
    this.calls.length = 0
  }
}

const emptyStatus: Status = { ready: false, label: 'Deaktiviert', version: '' }
const externalStatus = (label: string): Status => ({
  ready: true,
  effort: true,
  effortLevels: ['low', 'medium', 'high'],
  customModel: true,
  label,
  version: '1',
})

export type Role = {
  id: string
  name: string
  provider: Provider
  model: string
  entry: { id: string; tier: 'low' | 'medium' | 'high'; effort: boolean }
}

const beds: Testbed[] = []

/** One isolated integration testbed with a temporary in-memory profile. */
export class Testbed {
  readonly db = new History(':memory:')
  readonly providers = new Providers(process.cwd())
  readonly services = new SimulatedServices()
  readonly statuses: Record<Provider, Status>
  readonly runtime: Runtime
  readonly externalCalls: ExternalCall[] = []
  externalHandler: ExternalHandler = (call) => ({
    text: 'Extern ' + call.provider + ' ' + (call.model ?? ''),
    tokens: 17,
    ...(call.provider === 'claude' ? { usd: 0.25 } : {}),
  })
  private readonly positionId: string

  constructor() {
    beds.push(this)
    this.services.install()
    this.statuses = {
      codex: externalStatus('Test-Codex'),
      claude: externalStatus('Test-Claude'),
      ollama: emptyStatus,
      studio: emptyStatus,
      openai: emptyStatus,
      anthropic: emptyStatus,
      compatible: emptyStatus,
    }
    this.runtime = { providers: this.statuses }
    this.positionId = this.db.team.save({
      type: 'position',
      name: 'Technik',
      unit: null,
      policy: {
        online: 'allow',
        review: 'allow',
        contact: 'allow',
        context: 'allow',
        delegation: 'allow',
        paidModels: 'allow',
      },
    })
  }

  async refresh() {
    const [studio, ollama] = await Promise.all([
      this.providers.probe('studio'),
      this.providers.probe('ollama'),
    ])
    this.statuses.studio = studio
    this.statuses.ollama = ollama
  }

  ready = (provider: Provider) =>
    !['openai', 'anthropic', 'compatible'].includes(provider) && this.statuses[provider].ready

  add(
    provider: Provider,
    model: string,
    options: {
      name?: string
      tier?: 'low' | 'medium' | 'high'
      effort?: boolean
      instructions?: string
    } = {},
  ): Role {
    const name = options.name ?? provider + ' ' + model
    const id = this.db.team.save({
      type: 'agent',
      name,
      position: this.positionId,
      provider,
      model,
      instructions: options.instructions ?? '',
    })
    return {
      id,
      name,
      provider,
      model,
      entry: { id, tier: options.tier ?? 'medium', effort: options.effort ?? false },
    }
  }

  task(title: string, criteria: string, extra: Record<string, unknown> = {}): Task {
    return this.db.tasks.save({ form: { title, criteria, ...extra } })
  }

  steps(task: Form) {
    return plan(task, this.db.team.list(), this.ready, this.runtime)
  }

  runner(approve: (items: string[]) => boolean = () => true) {
    const invoke: Invoke = async (p, prompt, signal, publish, model, report, level) => {
      if (local(p)) {
        return this.providers.invoke(p, prompt, signal, publish, model, report, level)
      }
      const call: ExternalCall = {
        provider: p as 'codex' | 'claude',
        prompt,
        model,
        level,
      }
      this.externalCalls.push(call)
      const answer = await this.externalHandler(call)
      if (typeof answer === 'string') return answer
      if (answer.tokens !== undefined || answer.usd !== undefined)
        report?.({ tokens: answer.tokens, usd: answer.usd })
      return answer.text
    }
    return new TaskRunner(this.db, invoke, () => {}, approve, this.ready, this.runtime)
  }

  async run(runner: TaskRunner, task: Task, type: 'start' | 'resume' = 'start') {
    const current = this.db.tasks.get(task.id)
    return runner.start({
      id: current.id,
      type,
      version: current.version,
      plan: JSON.stringify(this.steps(current)),
    })
  }

  taskById(id: string) {
    return this.db.tasks.get(id)
  }

  usage() {
    return this.db.usage.recent().slice().reverse()
  }

  queueRetries(retries: number) {
    this.db.queue.configure({ ...initialQueue, retries })
  }

  close() {
    this.db.close()
  }
}

export function createBed() {
  return new Testbed()
}

export function closeBeds() {
  for (const bed of beds.splice(0)) {
    try {
      bed.close()
    } catch {
      /* Bereits geschlossen. */
    }
  }
}
