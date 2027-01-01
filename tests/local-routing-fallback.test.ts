import { afterEach, describe, expect, it, vi } from 'vitest'
import { closeBeds, createBed } from './local-routing-fixtures'
import { encode, ollamaLine, sse } from './local-models-helpers'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  closeBeds()
})

const ollamaJson = (text: string) =>
  new Response(
    ollamaLine({ message: { role: 'assistant', content: text } }) +
      ollamaLine({
        message: { content: '' },
        done: true,
        prompt_eval_count: 2,
        eval_count: 3,
      }),
    { status: 200 },
  )

async function escalationSetup() {
  const bed = createBed()
  bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: ['low', 'medium', 'high'] })
  bed.services.studio.add('google/gemma-4-26b-a4b')
  bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
  await bed.refresh()
  const primary = bed.add('ollama', 'qwen/qwen3-8b:latest', {
    name: 'Ollama Erstmodell',
    tier: 'low',
  })
  const fallback = bed.add('studio', 'google/gemma-4-26b-a4b', {
    name: 'Studio Ausfallreserve',
    tier: 'medium',
  })
  const alternative = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
    name: 'Studio Hochstufung',
    tier: 'high',
  })
  const reviewer = bed.add('codex', 'codex-mini', {
    name: 'Codex Prüfung',
    tier: 'high',
  })
  const task = bed.task('Kurz zusammenfassen', 'Kurz', {
    owner: '',
    reviewer: reviewer.id,
    routing: {
      localOnly: false,
      pool: [primary.entry, fallback.entry, alternative.entry],
      fallback: fallback.id,
      vote: 'switch',
    },
  })
  return { bed, primary, fallback, alternative, reviewer, task }
}

describe('LOCAL-ROUTING · K09 Ausfallersatz, lokale Bindung und Verbrauch', () => {
  it('setzt bei vorab nicht erreichbarem lokalem Dienst die freigegebene Reserve ein', async () => {
    const bed = createBed()
    bed.services.unreachable.ollama = true
    await bed.refresh()
    expect(bed.statuses.ollama.ready).toBe(false)
    expect(bed.statuses.ollama.label).toBe('Nicht erreichbar')
    const owner = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Ollama Lokal',
      tier: 'low',
    })
    const fallback = bed.add('codex', 'codex-mini', {
      name: 'Codex Ersatz',
      tier: 'low',
    })
    const task = bed.task('Antwort', 'Kurz', {
      owner: owner.id,
      routing: {
        localOnly: false,
        pool: [owner.entry, fallback.entry],
        fallback: fallback.id,
      },
    })
    const steps = bed.steps(task)
    expect(steps[0].agent.id).toBe(owner.id)
    expect(steps[0].offline).toBe(true)
    expect(steps[0].fallback?.agent.id).toBe(fallback.id)

    bed.services.resetCalls()
    const approve = vi.fn(() => true)
    const runner = bed.runner(approve)
    approve.mockReturnValueOnce(false)
    await expect(bed.run(runner, task)).rejects.toThrow('Freigabe abgelehnt')
    expect(bed.externalCalls).toHaveLength(0)
    expect(bed.services.chatCalls()).toHaveLength(0)
    expect(approve.mock.calls[0][0].join(' ')).toContain('Ersatz jetzt einsetzen')
    expect(approve.mock.calls[0][0].join(' ')).toContain('Codex Ersatz')
    expect(approve.mock.calls[0][0].join(' ')).toContain('online, Kosten möglich')

    await bed.run(runner, task)
    const current = bed.taskById(task.id)
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.[0].name).toBe('Codex Ersatz')
    expect(current.outputs?.[0].text).toBe('Extern codex codex-mini')
    expect(bed.services.chatCalls()).toHaveLength(0)
    expect(bed.externalCalls.map((c) => [c.provider, c.model])).toEqual([['codex', 'codex-mini']])
    expect(current.meter?.calls).toBe(1)
    expect(current.meter?.tokens).toBe(17)
    expect(bed.usage()).toHaveLength(1)
    expect(bed.usage()[0]).toMatchObject({
      source: 'Aufgabe',
      provider: 'codex',
      model: 'codex-mini',
      state: 'beendet',
      tokens: 17,
      usd: null,
    })
  })

  it('setzt bei entladenem LM-Studio-Modell die lokale Reserve ein, ohne ein anderes Studio-Modell zu wählen', async () => {
    const bed = createBed()
    bed.services.studio.add('google/gemma-4-26b-a4b')
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: [true, false] })
    await bed.refresh()
    expect(bed.statuses.studio.ready).toBe(true)
    const owner = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
      name: 'Studio Entladen',
      tier: 'low',
    })
    const fallback = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Ollama Reserve',
      tier: 'low',
    })
    const task = bed.task('Antwort', 'Kurz', {
      owner: owner.id,
      routing: {
        localOnly: true,
        pool: [owner.entry, fallback.entry],
        fallback: fallback.id,
      },
    })
    const steps = bed.steps(task)
    expect(steps[0].agent.id).toBe(owner.id)
    expect(steps[0].offline).toBe(true)
    expect(steps[0].fallback?.agent.id).toBe(fallback.id)

    bed.services.resetCalls()
    const approve = vi.fn(() => true)
    await bed.run(bed.runner(approve), task)
    const current = bed.taskById(task.id)
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.[0].name).toBe('Ollama Reserve')
    expect(bed.services.chatCalls().map((c) => [c.provider, c.body.model])).toEqual([
      ['ollama', 'qwen/qwen3-8b:latest'],
    ])
    expect(bed.services.chatCalls('studio')).toHaveLength(0)
    expect(bed.externalCalls).toHaveLength(0)
    expect(approve.mock.calls[0][0].join(' ')).toContain('Ersatz jetzt einsetzen')
    expect(approve.mock.calls[0][0].join(' ')).toContain('lokal')
    expect(bed.usage()[0]).toMatchObject({
      source: 'Aufgabe',
      provider: 'ollama',
      model: 'qwen/qwen3-8b:latest',
      state: 'beendet',
      tokens: 7,
    })
  })

  it('pausiert bei zur Laufzeit entladenem Modell und setzt die Reserve erst nach Freigabe ein', async () => {
    const bed = createBed()
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    await bed.refresh()
    const owner = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
      name: 'Studio Laufzeit',
      tier: 'low',
    })
    const fallback = bed.add('codex', 'codex-mini', {
      name: 'Codex Reserve',
      tier: 'low',
    })
    const task = bed.task('Antwort', 'Kurz', {
      owner: owner.id,
      routing: {
        localOnly: false,
        pool: [owner.entry, fallback.entry],
        fallback: fallback.id,
      },
    })
    bed.services.resetCalls()
    bed.services.studio.delete('qwen/qwen3-8b@q4_k_m')
    const approve = vi.fn(() => true)
    const runner = bed.runner(approve)
    await bed.run(runner, task)
    let current = bed.taskById(task.id)
    expect(current.state).toBe('Wartet auf Benutzer')
    expect(current.checkpoint?.outage).toBe('Verbindungs- oder Anbieterfehler')
    expect(current.checkpoint?.active).toBe(false)
    expect(current.meter?.calls).toBe(1)
    expect(current.meter?.tokens).toBeUndefined()
    expect(bed.services.chatCalls()).toHaveLength(0)
    expect(bed.externalCalls).toHaveLength(0)
    expect(bed.usage()).toHaveLength(1)
    expect(bed.usage()[0]).toMatchObject({
      source: 'Aufgabe',
      provider: 'studio',
      model: 'qwen/qwen3-8b@q4_k_m',
      state: 'Fehler',
      tokens: null,
    })

    approve.mockReturnValueOnce(false)
    await expect(bed.run(runner, task, 'resume')).rejects.toThrow('Freigabe abgelehnt')
    expect(bed.externalCalls).toHaveLength(0)
    expect(approve.mock.calls.at(-1)?.[0].join(' ')).toContain(
      'Erneuter Versuch nach Verbindungs- oder Anbieterfehler',
    )
    expect(approve.mock.calls.at(-1)?.[0].join(' ')).toContain('Verbrauch möglich')

    await bed.run(runner, task, 'resume')
    current = bed.taskById(task.id)
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.[0].name).toBe('Codex Reserve')
    expect(current.meter?.calls).toBe(2)
    expect(current.meter?.tokens).toBeUndefined()
    expect(bed.externalCalls.map((c) => c.provider)).toEqual(['codex'])
    expect(bed.usage().map((r) => [r.source, r.provider, r.model, r.state, r.tokens])).toEqual([
      ['Aufgabe', 'studio', 'qwen/qwen3-8b@q4_k_m', 'Fehler', null],
      ['Aufgabe', 'codex', 'codex-mini', 'beendet', 17],
    ])
  })

  it('pausiert bei Verbindungsabbruch während der Antwort ohne automatische Wiederholung', async () => {
    const bed = createBed()
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    await bed.refresh()
    const owner = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
      name: 'Studio Abbruch',
      tier: 'low',
    })
    const fallback = bed.add('codex', 'codex-mini', {
      name: 'Codex Reserve',
      tier: 'low',
    })
    const task = bed.task('Antwort', 'Kurz', {
      owner: owner.id,
      routing: {
        localOnly: false,
        pool: [owner.entry, fallback.entry],
        fallback: fallback.id,
      },
    })
    bed.queueRetries(3)
    bed.services.chat = () => {
      let sent = false
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encode(
                sse({ choices: [{ delta: { content: 'Teil' } }] }) +
                  sse({ choices: [], usage: { total_tokens: 5 } }),
              ),
            )
          },
          pull(controller) {
            if (!sent) {
              sent = true
              controller.error(new TypeError('socket terminated'))
            }
          },
        }),
        { status: 200 },
      )
    }

    bed.services.resetCalls()
    const runner = bed.runner()
    await bed.run(runner, task)
    let current = bed.taskById(task.id)
    expect(current.state).toBe('Wartet auf Benutzer')
    expect(current.checkpoint?.outage).toBe('Verbindungs- oder Anbieterfehler')
    expect(current.checkpoint?.active).toBe(false)
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(1)
    expect(current.meter?.tokens).toBe(5)
    expect(bed.usage()).toHaveLength(1)
    expect(bed.usage()[0]).toMatchObject({
      provider: 'studio',
      model: 'qwen/qwen3-8b@q4_k_m',
      state: 'Fehler',
      tokens: 5,
    })

    await bed.run(runner, task, 'resume')
    current = bed.taskById(task.id)
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.[0].name).toBe('Codex Reserve')
    expect(bed.services.chatCalls()).toHaveLength(1)
    expect(bed.externalCalls).toHaveLength(1)
    expect(current.meter?.calls).toBe(2)
    expect(current.meter?.tokens).toBe(22)
    expect(bed.usage().map((r) => [r.source, r.provider, r.model, r.state, r.tokens])).toEqual([
      ['Aufgabe', 'studio', 'qwen/qwen3-8b@q4_k_m', 'Fehler', 5],
      ['Aufgabe', 'codex', 'codex-mini', 'beendet', 17],
    ])
  })

  it('nutzt die lokale Reserve nur für den offenen Schritt und kehrt danach zum regulären Profil zurück', async () => {
    const bed = createBed()
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: ['low', 'medium', 'high'] })
    bed.services.studio.add('google/gemma-4-26b-a4b')
    await bed.refresh()
    const owner = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Ollama Regulär',
      tier: 'low',
    })
    const fallback = bed.add('studio', 'google/gemma-4-26b-a4b', {
      name: 'Studio Reserve',
      tier: 'low',
    })
    const task = bed.task('Antwort', 'Kurz', {
      owner: owner.id,
      subtasks: 'Erster Teil\nZweiter Teil',
      routing: {
        localOnly: true,
        pool: [owner.entry, fallback.entry],
        fallback: fallback.id,
      },
    })
    let failed = false
    bed.services.chat = ({ provider }) => {
      if (provider === 'ollama' && !failed) {
        failed = true
        return new Response('', { status: 503 })
      }
      return undefined
    }
    bed.queueRetries(3)
    bed.services.resetCalls()
    const runner = bed.runner()
    await bed.run(runner, task)
    let current = bed.taskById(task.id)
    expect(current.checkpoint?.outage).toBe('Verbindungs- oder Anbieterfehler')
    expect(current.outputs ?? []).toHaveLength(0)
    expect(bed.services.chatCalls().map((c) => c.provider)).toEqual(['ollama'])
    expect(current.meter?.calls).toBe(1)

    await bed.run(runner, task, 'resume')
    current = bed.taskById(task.id)
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.map((o) => o.name)).toEqual(['Studio Reserve', 'Ollama Regulär'])
    expect(current.outputs?.map((o) => o.line)).toEqual(['Erster Teil', 'Zweiter Teil'])
    expect(bed.services.chatCalls().map((c) => [c.provider, c.body.model])).toEqual([
      ['ollama', 'qwen/qwen3-8b:latest'],
      ['studio', 'google/gemma-4-26b-a4b'],
      ['ollama', 'qwen/qwen3-8b:latest'],
    ])
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(3)
    expect(current.meter?.tokens).toBeUndefined()
    expect(bed.usage().map((r) => [r.provider, r.model, r.state, r.tokens])).toEqual([
      ['ollama', 'qwen/qwen3-8b:latest', 'Fehler', null],
      ['studio', 'google/gemma-4-26b-a4b', 'beendet', 7],
      ['ollama', 'qwen/qwen3-8b:latest', 'beendet', 7],
    ])
  })

  it('verhindert nach fehlgeschlagener Reserve die stille Rückkehr zum Erstmodell', async () => {
    const bed = createBed()
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: ['low', 'medium', 'high'] })
    bed.services.studio.add('google/gemma-4-26b-a4b')
    await bed.refresh()
    const owner = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Ollama Erstmodell',
      tier: 'low',
    })
    const fallback = bed.add('studio', 'google/gemma-4-26b-a4b', {
      name: 'Studio Reserve',
      tier: 'low',
    })
    const task = bed.task('Antwort', 'Kurz', {
      owner: owner.id,
      routing: {
        localOnly: true,
        pool: [owner.entry, fallback.entry],
        fallback: fallback.id,
      },
    })
    bed.services.chat = () => new Response('', { status: 503 })
    bed.services.resetCalls()
    const approve = vi.fn(() => true)
    const runner = bed.runner(approve)
    await bed.run(runner, task)
    approve.mockReturnValueOnce(false)
    await expect(bed.run(runner, task, 'resume')).rejects.toThrow('Freigabe abgelehnt')
    await bed.run(runner, task, 'resume')
    await bed.run(runner, task, 'resume')
    const current = bed.taskById(task.id)
    expect(current.state).toBe('Wartet auf Benutzer')
    expect(current.checkpoint?.outage).toBe('Verbindungs- oder Anbieterfehler')
    expect(bed.services.chatCalls().map((c) => c.provider)).toEqual(['ollama', 'studio', 'studio'])
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(3)
    expect(bed.usage().map((r) => [r.provider, r.state, r.tokens])).toEqual([
      ['ollama', 'Fehler', null],
      ['studio', 'Fehler', null],
      ['studio', 'Fehler', null],
    ])
  })

  it('verweigert externe Reserve und externe Alternativen bei lokaler Bindung vollständig', async () => {
    const bed = createBed()
    bed.services.studio.add('google/gemma-4-26b-a4b')
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    bed.services.studio.add('meta-llama/llama-3.2-3b')
    await bed.refresh()
    const localLow = bed.add('studio', 'google/gemma-4-26b-a4b', {
      name: 'Lokal Klein',
      tier: 'low',
    })
    const localHigh = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
      name: 'Lokal Groß',
      tier: 'high',
    })
    const localReview = bed.add('studio', 'meta-llama/llama-3.2-3b', {
      name: 'Lokal Prüfung',
      tier: 'medium',
    })
    const external = bed.add('codex', 'codex-mini', { name: 'Extern Ersatz', tier: 'high' })
    const bound = bed.task('Antwort', 'Kurz', {
      owner: localLow.id,
      routing: {
        localOnly: true,
        pool: [localLow.entry, external.entry],
        fallback: external.id,
      },
    })
    expect(() => bed.steps(bound)).toThrow('Ausfallprofil nicht verfügbar oder nicht zulässig')
    bed.services.resetCalls()
    const runner = bed.runner()
    await expect(bed.run(runner, bound)).rejects.toThrow(
      'Ausfallprofil nicht verfügbar oder nicht zulässig',
    )
    expect(bed.services.chatCalls()).toHaveLength(0)
    expect(bed.externalCalls).toHaveLength(0)

    const auto = bed.task('Kurz zusammenfassen', 'Kurz', {
      reviewer: localReview.id,
      routing: {
        localOnly: true,
        pool: [localLow.entry, localHigh.entry, external.entry],
        vote: 'switch',
      },
    })
    const steps = bed.steps(auto)
    expect(steps[0].agent.provider).toBe('studio')
    expect(steps[0].agent.id).toBe(localLow.id)
    expect(steps[0].alternative?.agent.provider).toBe('studio')
    expect(steps[0].alternative?.agent.id).toBe(localHigh.id)
    await bed.run(runner, auto)
    expect(bed.externalCalls).toHaveLength(0)
    expect(bed.services.chatCalls().map((c) => [c.provider, c.body.model])).toEqual([
      ['studio', 'google/gemma-4-26b-a4b'],
      ['studio', 'meta-llama/llama-3.2-3b'],
    ])
  })

  it('trennt fachliche Hochstufung vom Ausfallersatz und verwendet die Reserve nicht als Alternative', async () => {
    const { bed, primary, fallback, alternative, reviewer, task } = await escalationSetup()
    const steps = bed.steps(task)
    expect(steps).toHaveLength(2)
    expect(steps[0].agent.id).toBe(primary.id)
    expect(steps[0].fallback?.agent.id).toBe(fallback.id)
    expect(steps[0].alternative?.agent.id).toBe(alternative.id)
    expect(steps[0].fallback?.agent.id).not.toBe(steps[0].alternative?.agent.id)
    expect(steps[1].agent.id).toBe(reviewer.id)
    expect(steps[1].fallback).toBeUndefined()
    expect(steps[1].alternative).toBeUndefined()

    let raised = false
    bed.services.chat = ({ provider, model }) => {
      if (provider === 'ollama' && model === primary.model && !raised) {
        raised = true
        return ollamaJson(JSON.stringify({ nexus: 'raise', reason: 'Mehr Leistung nötig' }))
      }
      return undefined
    }
    bed.externalHandler = (call) => {
      if (call.prompt.includes('Bewerte ausschließlich')) {
        expect(call.prompt).toContain(alternative.name)
        return { text: JSON.stringify({ nexus: 'approve', reason: 'Stufe nötig' }), tokens: 9 }
      }
      return { text: 'Review ' + call.provider, tokens: 9 }
    }
    bed.services.resetCalls()
    await bed.run(bed.runner(), task)
    const current = bed.taskById(task.id)
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.map((o) => o.name)).toEqual(['Studio Hochstufung', 'Codex Prüfung'])
    expect(current.outputs?.[0].text).toBe('Antwort qwen/qwen3-8b@q4_k_m')
    expect(bed.services.chatCalls().map((c) => [c.provider, c.body.model])).toEqual([
      ['ollama', 'qwen/qwen3-8b:latest'],
      ['studio', 'qwen/qwen3-8b@q4_k_m'],
    ])
    expect(bed.services.chatCalls().some((c) => c.body.model === fallback.model)).toBe(false)
    expect(bed.externalCalls.map((c) => c.provider)).toEqual(['codex', 'codex'])
    expect(current.meter?.calls).toBe(4)
    expect(current.meter?.tokens).toBe(30)
    expect(bed.usage().map((r) => [r.source, r.provider, r.model, r.state, r.tokens])).toEqual([
      ['Aufgabe', 'ollama', 'qwen/qwen3-8b:latest', 'beendet', 5],
      ['Abstimmung', 'codex', 'codex-mini', 'beendet', 9],
      ['Erhöhung', 'studio', 'qwen/qwen3-8b@q4_k_m', 'beendet', 7],
      ['Review', 'codex', 'codex-mini', 'beendet', 9],
    ])
  })

  it('setzt die Reserve nicht bei einem Fehler der fachlichen Hochstufung ein', async () => {
    const { bed, primary, fallback, alternative, task } = await escalationSetup()
    bed.services.chat = ({ provider, model }) => {
      if (provider === 'ollama' && model === primary.model)
        return ollamaJson(JSON.stringify({ nexus: 'raise', reason: 'Mehr Leistung nötig' }))
      if (provider === 'studio' && model === alternative.model)
        return new Response('', { status: 503 })
      return undefined
    }
    bed.externalHandler = () => ({
      text: JSON.stringify({ nexus: 'approve', reason: 'Stufe nötig' }),
      tokens: 9,
    })
    bed.services.resetCalls()
    await bed.run(bed.runner(), task)
    const current = bed.taskById(task.id)
    expect(current.state).toBe('Blockiert')
    expect(current.checkpoint?.outage).toBeUndefined()
    expect(current.readyForApproval).toBe(false)
    expect(current.outputs ?? []).toHaveLength(0)
    expect(bed.services.chatCalls().map((c) => [c.provider, c.body.model])).toEqual([
      ['ollama', 'qwen/qwen3-8b:latest'],
      ['studio', 'qwen/qwen3-8b@q4_k_m'],
    ])
    expect(bed.services.chatCalls().some((c) => c.body.model === fallback.model)).toBe(false)
    expect(bed.externalCalls).toHaveLength(1)
    expect(current.meter?.calls).toBe(3)
    expect(current.meter?.tokens).toBeUndefined()
    expect(bed.usage().map((r) => [r.source, r.provider, r.model, r.state, r.tokens])).toEqual([
      ['Aufgabe', 'ollama', 'qwen/qwen3-8b:latest', 'beendet', 5],
      ['Abstimmung', 'codex', 'codex-mini', 'beendet', 9],
      ['Erhöhung', 'studio', 'qwen/qwen3-8b@q4_k_m', 'Fehler', null],
    ])
  })

  it('setzt die Reserve nicht bei einem Fehler des Review-Aufrufs ein und wiederholt ihn nicht automatisch', async () => {
    const bed = createBed()
    bed.services.studio.add('google/gemma-4-26b-a4b')
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: ['low', 'medium', 'high'] })
    await bed.refresh()
    const owner = bed.add('studio', 'google/gemma-4-26b-a4b', {
      name: 'Studio Arbeit',
      tier: 'low',
    })
    const reviewer = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Ollama Review',
      tier: 'high',
    })
    const fallback = bed.add('codex', 'codex-mini', { name: 'Codex Reserve', tier: 'high' })
    const task = bed.task('Kurz zusammenfassen', 'Kurz', {
      owner: owner.id,
      reviewer: reviewer.id,
      routing: {
        localOnly: false,
        pool: [owner.entry, reviewer.entry, fallback.entry],
        fallback: fallback.id,
      },
    })
    const steps = bed.steps(task)
    expect(steps[0].fallback?.agent.id).toBe(fallback.id)
    expect(steps[1].agent.id).toBe(reviewer.id)
    expect(steps[1].fallback).toBeUndefined()
    bed.services.chat = ({ provider }) =>
      provider === 'ollama' ? new Response('', { status: 503 }) : undefined
    bed.queueRetries(3)
    bed.services.resetCalls()
    await bed.run(bed.runner(), task)
    const current = bed.taskById(task.id)
    expect(current.state).toBe('Blockiert')
    expect(current.checkpoint?.outage).toBeUndefined()
    expect(current.outputs).toHaveLength(1)
    expect(current.outputs?.[0].name).toBe('Studio Arbeit')
    expect(bed.services.chatCalls().map((c) => [c.provider, c.body.model])).toEqual([
      ['studio', 'google/gemma-4-26b-a4b'],
      ['ollama', 'qwen/qwen3-8b:latest'],
    ])
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(2)
    expect(current.meter?.tokens).toBeUndefined()
    expect(bed.usage().map((r) => [r.source, r.provider, r.model, r.state, r.tokens])).toEqual([
      ['Aufgabe', 'studio', 'google/gemma-4-26b-a4b', 'beendet', 7],
      ['Review', 'ollama', 'qwen/qwen3-8b:latest', 'Fehler', null],
    ])
  })
})
