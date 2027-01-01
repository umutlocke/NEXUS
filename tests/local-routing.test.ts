import { afterEach, describe, expect, it } from 'vitest'
import { capabilities } from '../shared/capabilities'
import { closeBeds, createBed } from './local-routing-fixtures'

afterEach(() => {
  closeBeds()
})

describe('LOCAL-ROUTING · K08 mit echten lokalen Modellkennungen', () => {
  it('erkennt LM Studio und Ollama mit ihren tatsächlichen Kennungen exakt', async () => {
    const bed = createBed()
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    bed.services.ollama.set('hf.co/team/repo:q4_k_m', { levels: ['low', 'medium', 'high'] })
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: [true, false] })
    await bed.refresh()

    expect(bed.statuses.studio.ready).toBe(true)
    expect(bed.statuses.studio.label).toBe('1 lokal')
    expect(bed.statuses.studio.models?.map((m) => m.name)).toEqual(['qwen/qwen3-8b@q4_k_m'])
    expect(bed.statuses.ollama.ready).toBe(true)
    expect(bed.statuses.ollama.label).toBe('2 lokal')
    expect(bed.statuses.ollama.models?.map((m) => m.name)).toEqual([
      'hf.co/team/repo:q4_k_m',
      'qwen/qwen3-8b:latest',
    ])
    expect(
      bed.statuses.ollama.models?.find((m) => m.name === 'qwen/qwen3-8b:latest')?.levels,
    ).toEqual([true, false])
    expect(bed.services.calls.filter((c) => c.path === '/api/show').map((c) => c.model)).toEqual(
      expect.arrayContaining(['hf.co/team/repo:q4_k_m', 'qwen/qwen3-8b:latest']),
    )

    expect(capabilities('studio', bed.statuses.studio, 'qwen/qwen3-8b@q4_k_m').available).toBe(true)
    expect(capabilities('studio', bed.statuses.studio, 'qwen/qwen3-8b').available).toBe(false)
    expect(capabilities('studio', bed.statuses.studio, 'qwen/qwen3-8b@q4_k_m:2').available).toBe(
      false,
    )
    expect(capabilities('ollama', bed.statuses.ollama, 'qwen/qwen3-8b:latest').available).toBe(true)
    expect(capabilities('ollama', bed.statuses.ollama, 'qwen/qwen3-8b').available).toBe(false)
    expect(capabilities('ollama', bed.statuses.ollama, 'hf.co/team/repo:q4_k_m').levels).toEqual([
      'low',
      'medium',
      'high',
    ])
  })

  it('wählt bei einer einfachen Aufgabe die lokale Stufe low und sendet die exakte LM-Studio-Kennung', async () => {
    const bed = createBed()
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: ['low', 'medium', 'high'] })
    bed.services.tokenCounts.set('qwen/qwen3-8b@q4_k_m', 11)
    await bed.refresh()
    const low = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', { name: 'Studio Sparsam', tier: 'low' })
    const high = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Ollama Stark',
      tier: 'high',
      effort: true,
    })
    const task = bed.task('Kurz zusammenfassen', 'Kurz und sachlich', {
      routing: { localOnly: true, pool: [low.entry, high.entry] },
    })
    const steps = bed.steps(task)
    expect(steps).toHaveLength(1)
    expect(steps[0].agent.id).toBe(low.id)
    expect(steps[0].route.reason).toContain('Kurze Textverarbeitung')
    expect(steps[0].route.reason).toContain('Ziel low')
    expect(steps[0].route.reason).toContain('lokaler Dienst')
    expect(steps[0].route.level).toBeUndefined()

    bed.services.resetCalls()
    await bed.run(bed.runner(), task)
    const current = bed.taskById(task.id)
    expect(current.state).toBe('Wartet auf Benutzer')
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.[0].name).toBe('Studio Sparsam')
    expect(current.outputs?.[0].text).toBe('Antwort qwen/qwen3-8b@q4_k_m')
    const chats = bed.services.chatCalls()
    expect(chats).toHaveLength(1)
    expect(chats[0].provider).toBe('studio')
    expect(chats[0].body.model).toBe('qwen/qwen3-8b@q4_k_m')
    expect(chats[0].body.stream).toBe(true)
    expect(chats[0].body.stream_options).toEqual({ include_usage: true })
    expect(bed.externalCalls).toHaveLength(0)
    expect(current.meter?.calls).toBe(1)
    expect(current.meter?.tokens).toBe(11)
    const rows = bed.usage()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      source: 'Aufgabe',
      provider: 'studio',
      model: 'qwen/qwen3-8b@q4_k_m',
      state: 'beendet',
      tokens: 11,
      usd: null,
    })
  })

  it('wählt bei einer mittleren Aufgabe das mittlere lokale Modell mit Denkstufe medium', async () => {
    const bed = createBed()
    bed.services.studio.add('google/gemma-4-26b-a4b')
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: ['low', 'medium', 'high'] })
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    bed.services.tokenCounts.set('qwen/qwen3-8b:latest', 13)
    await bed.refresh()
    const low = bed.add('studio', 'google/gemma-4-26b-a4b', { name: 'Studio Klein', tier: 'low' })
    const medium = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Ollama Mittel',
      tier: 'medium',
      effort: true,
    })
    const high = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
      name: 'Studio Groß',
      tier: 'high',
      effort: true,
    })
    const task = bed.task('Code prüfen und Fehler analysieren', 'Kurz und konkret', {
      routing: { localOnly: true, pool: [low.entry, medium.entry, high.entry] },
    })
    const steps = bed.steps(task)
    expect(steps[0].agent.id).toBe(medium.id)
    expect(steps[0].route.reason).toContain('Entwicklung oder Analyse')
    expect(steps[0].route.reason).toContain('Ziel medium')
    expect(steps[0].route.level).toBe('medium')
    expect(steps[0].route.higher).toBe('high')

    bed.services.resetCalls()
    await bed.run(bed.runner(), task)
    const current = bed.taskById(task.id)
    expect(current.outputs?.[0].name).toBe('Ollama Mittel')
    const chats = bed.services.chatCalls()
    expect(chats).toHaveLength(1)
    expect(chats[0].provider).toBe('ollama')
    expect(chats[0].body.model).toBe('qwen/qwen3-8b:latest')
    expect(chats[0].body.think).toBe('medium')
    expect(current.meter?.calls).toBe(1)
    expect(current.meter?.tokens).toBe(13)
    expect(bed.usage()[0]).toMatchObject({
      provider: 'ollama',
      model: 'qwen/qwen3-8b:latest',
      state: 'beendet',
      tokens: 13,
    })
    expect(bed.externalCalls).toHaveLength(0)
  })

  it('wählt bei einer komplexen Aufgabe die höchste lokale Stufe und Denkstufe high', async () => {
    const bed = createBed()
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: ['low', 'medium', 'high'] })
    bed.services.ollama.set('hf.co/team/repo:q4_k_m', { levels: ['low', 'medium', 'high'] })
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    bed.services.tokenCounts.set('hf.co/team/repo:q4_k_m', 19)
    await bed.refresh()
    const low = bed.add('ollama', 'qwen/qwen3-8b:latest', { name: 'Ollama Klein', tier: 'low' })
    const medium = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
      name: 'Studio Mittel',
      tier: 'medium',
    })
    const high = bed.add('ollama', 'hf.co/team/repo:q4_k_m', {
      name: 'Ollama Architektur',
      tier: 'high',
      effort: true,
    })
    const task = bed.task('Sicherheitsarchitektur und Migration bewerten', 'Kurz begründen', {
      routing: { localOnly: true, pool: [low.entry, medium.entry, high.entry] },
    })
    const steps = bed.steps(task)
    expect(steps[0].agent.id).toBe(high.id)
    expect(steps[0].route.reason).toContain('Architektur oder Risiko')
    expect(steps[0].route.reason).toContain('Ziel high')
    expect(steps[0].route.level).toBe('high')
    expect(steps[0].route.higher).toBeUndefined()

    bed.services.resetCalls()
    await bed.run(bed.runner(), task)
    const current = bed.taskById(task.id)
    expect(current.outputs?.[0].name).toBe('Ollama Architektur')
    const chats = bed.services.chatCalls()
    expect(chats).toHaveLength(1)
    expect(chats[0].provider).toBe('ollama')
    expect(chats[0].body.model).toBe('hf.co/team/repo:q4_k_m')
    expect(chats[0].body.think).toBe('high')
    expect(current.meter?.tokens).toBe(19)
    expect(bed.usage()[0]).toMatchObject({
      provider: 'ollama',
      model: 'hf.co/team/repo:q4_k_m',
      tokens: 19,
      state: 'beendet',
    })
    expect(bed.externalCalls).toHaveLength(0)
  })

  it('wählt pro Unteraufgabe unterschiedliche lokale Modelle und Stufen', async () => {
    const bed = createBed()
    bed.services.studio.add('google/gemma-4-26b-a4b')
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: ['low', 'medium', 'high'] })
    bed.services.ollama.set('hf.co/team/repo:q4_k_m', { levels: ['low', 'medium', 'high'] })
    bed.services.tokenCounts.set('google/gemma-4-26b-a4b', 5)
    bed.services.tokenCounts.set('qwen/qwen3-8b:latest', 7)
    bed.services.tokenCounts.set('hf.co/team/repo:q4_k_m', 9)
    await bed.refresh()
    const low = bed.add('studio', 'google/gemma-4-26b-a4b', { name: 'Studio Klein', tier: 'low' })
    const medium = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Ollama Mittel',
      tier: 'medium',
      effort: true,
    })
    const high = bed.add('ollama', 'hf.co/team/repo:q4_k_m', {
      name: 'Ollama Groß',
      tier: 'high',
      effort: true,
    })
    const task = bed.task('Mehrere Aufgaben bearbeiten', 'Kurz und prüfbar', {
      subtasks:
        'Kurz sortieren\nModul implementieren und debuggen\nSicherheitsarchitektur und Migration bewerten',
      routing: { localOnly: true, pool: [low.entry, medium.entry, high.entry] },
    })
    const steps = bed.steps(task)
    expect(steps).toHaveLength(3)
    expect(steps.map((s) => s.agent.id)).toEqual([low.id, medium.id, high.id])
    expect(steps.map((s) => s.route.level)).toEqual([undefined, 'medium', 'high'])

    bed.services.resetCalls()
    await bed.run(bed.runner(), task)
    const current = bed.taskById(task.id)
    expect(current.readyForApproval).toBe(true)
    expect(current.outputs?.map((o) => o.name)).toEqual([
      'Studio Klein',
      'Ollama Mittel',
      'Ollama Groß',
    ])
    expect(current.outputs?.map((o) => o.line)).toEqual([
      'Kurz sortieren',
      'Modul implementieren und debuggen',
      'Sicherheitsarchitektur und Migration bewerten',
    ])
    const chats = bed.services.chatCalls()
    expect(chats.map((c) => [c.provider, c.body.model, c.body.think])).toEqual([
      ['studio', 'google/gemma-4-26b-a4b', undefined],
      ['ollama', 'qwen/qwen3-8b:latest', 'medium'],
      ['ollama', 'hf.co/team/repo:q4_k_m', 'high'],
    ])
    expect(current.meter?.calls).toBe(3)
    expect(current.meter?.tokens).toBe(21)
    expect(bed.usage().map((r) => [r.source, r.provider, r.model, r.tokens, r.state])).toEqual([
      ['Aufgabe', 'studio', 'google/gemma-4-26b-a4b', 5, 'beendet'],
      ['Aufgabe', 'ollama', 'qwen/qwen3-8b:latest', 7, 'beendet'],
      ['Aufgabe', 'ollama', 'hf.co/team/repo:q4_k_m', 9, 'beendet'],
    ])
    expect(bed.externalCalls).toHaveLength(0)
  })

  it('bevorzugt bei gleicher Eignung den lokalen Dienst und berücksichtigt fachliche Hinweise', async () => {
    const bed = createBed()
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: [true, false] })
    await bed.refresh()
    const studio = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
      name: 'Lokal',
      tier: 'low',
      instructions: 'Übersetzung',
    })
    const claude = bed.add('claude', 'sonnet', {
      name: 'Claude',
      tier: 'low',
      instructions: 'Übersetzung',
    })
    const codex = bed.add('codex', 'codex-mini', {
      name: 'Codex',
      tier: 'low',
      instructions: 'Übersetzung',
    })
    const ollama = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Sortierer',
      tier: 'low',
      instructions: 'Sortierung',
    })
    const equal = bed.task('Kurz zusammenfassen', 'Kurz', {
      routing: { localOnly: false, pool: [studio.entry, claude.entry, codex.entry] },
    })
    const equalSteps = bed.steps(equal)
    expect(equalSteps[0].agent.id).toBe(studio.id)
    expect(equalSteps[0].route.reason).toContain('lokaler Dienst')

    const specialized = bed.task('Sortierung der Liste prüfen', 'Kurz', {
      routing: {
        localOnly: false,
        pool: [studio.entry, claude.entry, codex.entry, ollama.entry],
      },
    })
    const specializedSteps = bed.steps(specialized)
    expect(specializedSteps[0].agent.id).toBe(ollama.id)

    bed.services.resetCalls()
    await bed.run(bed.runner(), equal)
    expect(bed.externalCalls).toHaveLength(0)
    expect(bed.services.chatCalls().map((c) => c.body.model)).toEqual(['qwen/qwen3-8b@q4_k_m'])
    expect(bed.usage()[0]).toMatchObject({ provider: 'studio', model: 'qwen/qwen3-8b@q4_k_m' })
  })

  it('wählt ein ungeladenes lokales Modell nicht aus und versucht keinen externen Ausweg bei lokaler Bindung', async () => {
    const bed = createBed()
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: [true, false] })
    await bed.refresh()
    const missing = bed.add('studio', 'qwen/qwen3-8b', {
      name: 'Studio Ohne Variante',
      tier: 'low',
    })
    const task = bed.task('Kurz antworten', 'Kurz', {
      owner: missing.id,
      routing: { localOnly: true, pool: [missing.entry] },
    })
    expect(() => bed.steps(task)).toThrow('Kein zulässiges Profil')
    bed.services.resetCalls()
    const runner = bed.runner()
    await expect(bed.run(runner, task)).rejects.toThrow('Kein zulässiges Profil')
    expect(bed.services.chatCalls()).toHaveLength(0)
    expect(bed.externalCalls).toHaveLength(0)
  })

  it('unterscheidet Varianten, Instanzen und Tags mit Schrägstrich und Denkstufe exakt', async () => {
    const bed = createBed()
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m')
    bed.services.studio.add('qwen/qwen3-8b@q4_k_m:2')
    bed.services.ollama.set('qwen/qwen3-8b:latest', { levels: [true, false] })
    await bed.refresh()
    expect(bed.statuses.studio.models?.map((m) => m.name)).toEqual([
      'qwen/qwen3-8b@q4_k_m',
      'qwen/qwen3-8b@q4_k_m:2',
    ])
    const instanceOne = bed.add('studio', 'qwen/qwen3-8b@q4_k_m', {
      name: 'Studio Instanz Eins',
      tier: 'low',
    })
    const instanceTwo = bed.add('studio', 'qwen/qwen3-8b@q4_k_m:2', {
      name: 'Studio Instanz Zwei',
      tier: 'medium',
    })
    const thinking = bed.add('ollama', 'qwen/qwen3-8b:latest', {
      name: 'Ollama Denker',
      tier: 'high',
      effort: true,
    })
    const routing = {
      localOnly: true,
      pool: [instanceOne.entry, instanceTwo.entry, thinking.entry],
    }
    const mediumTask = bed.task('Code analysieren', 'Kurz', { routing })
    expect(bed.steps(mediumTask)[0].agent.id).toBe(instanceTwo.id)
    bed.services.resetCalls()
    await bed.run(bed.runner(), mediumTask)
    expect(bed.services.chatCalls().map((c) => [c.provider, c.body.model])).toEqual([
      ['studio', 'qwen/qwen3-8b@q4_k_m:2'],
    ])

    const complexTask = bed.task('Sicherheitsarchitektur und Migration bewerten', 'Kurz', {
      routing,
    })
    const complexSteps = bed.steps(complexTask)
    expect(complexSteps[0].agent.id).toBe(thinking.id)
    expect(complexSteps[0].route.level).toBe(true)
    bed.services.resetCalls()
    await bed.run(bed.runner(), complexTask)
    const chats = bed.services.chatCalls()
    expect(chats).toHaveLength(1)
    expect(chats[0].provider).toBe('ollama')
    expect(chats[0].body.model).toBe('qwen/qwen3-8b:latest')
    expect(chats[0].body.think).toBe(true)
    expect(bed.usage().at(-1)).toMatchObject({
      provider: 'ollama',
      model: 'qwen/qwen3-8b:latest',
      state: 'beendet',
    })
    expect(bed.externalCalls).toHaveLength(0)
  })
})
