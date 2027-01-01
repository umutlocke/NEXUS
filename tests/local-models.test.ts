import { afterEach, describe, expect, it, vi } from 'vitest'
import { Harness } from '../core/harness'
import { Providers } from '../core/providers'
import { discover, localChat } from '../core/local'
import { parseProfiles, profileExport } from '../shared/profiles'
import { blank, problems, type Draft } from '../shared/onboarding'
import {
  parseProfileModel,
  teamAction,
  validProfileModel,
  type Provider,
  type Request,
} from '../shared/api'
import { validLocalModelId } from '../shared/local-models'
import { capabilities } from '../shared/capabilities'
import {
  closeStores,
  info,
  ollamaLine,
  position,
  sseReply,
  store,
  stubFetch,
} from './local-models-helpers'

afterEach(() => {
  vi.unstubAllGlobals()
  closeStores()
})

const draftWith = (provider: 'studio' | 'ollama' | 'codex', model: string): Draft => ({
  ...blank(),
  roles: [
    {
      key: 'dev',
      name: 'Entwicklung',
      unit: null,
      brief: 'Test',
      provider,
      person: 'Nora',
      model,
      rights: {},
    },
  ],
})

describe('lokale Modellkennungen', () => {
  it('akzeptiert dokumentierte Kennungen und lehnt Pfade, Steuerzeichen und Cloud ab', () => {
    const validStudio = [
      'qwen/qwen3-8b',
      'google/gemma-4-26b-a4b',
      'lmstudio-community/qwen3-8b-gguf',
      'deepseek-r1',
      'qwen/qwen3-8b@q4_k_m',
      'qwen/qwen3-8b:2',
      'qwen/qwen3-8b@q4_k_m:2',
      'text-embedding-nomic-embed-text-v1.5',
    ]
    const validOllama = [
      'qwen3:8b',
      'qwen/qwen3-8b',
      'qwen/qwen3-8b:latest',
      'host:11434/namespace/model:tag',
      'hf.co/CompendiumLabs/bge-m3:latest',
      'example/model:3b-q8_0',
      'model@sha256:' + 'a'.repeat(64),
    ]
    for (const value of validStudio) expect(validLocalModelId('studio', value)).toBe(true)
    for (const value of validOllama) expect(validLocalModelId('ollama', value)).toBe(true)

    const invalid = [
      '',
      ' ',
      '/qwen/qwen3-8b',
      'qwen/qwen3-8b/',
      'qwen//qwen3-8b',
      'qwen /qwen3-8b',
      '../qwen3-8b',
      'qwen/../qwen3-8b',
      'qwen\\qwen3-8b',
      'qwen/qwen3-8b%2f..',
      'qwen/qwen3-8b\n',
      'qwen/qwen3-8b\0',
      'qwen/qwen3-8b\t',
      'qwen/模型',
      'qwen/qwen3-8b;rm',
      'qwen/qwen3-8b --flag',
      'http://127.0.0.1:1234/v1',
      'file:///etc/passwd',
      '-qwen/model',
      'qwen/qwen3-8b@?',
      'x'.repeat(101),
      'qwen/qwen3-cloud',
      'cloud/qwen3-8b',
    ]
    for (const value of invalid) {
      expect(validLocalModelId('studio', value), 'studio ' + JSON.stringify(value)).toBe(false)
      expect(validLocalModelId('ollama', value), 'ollama ' + JSON.stringify(value)).toBe(false)
    }
    // Provider-specific separators stay separate.
    expect(validLocalModelId('studio', 'host/ns/model')).toBe(false)
    expect(validLocalModelId('ollama', 'host/ns/model')).toBe(true)
    expect(validLocalModelId('studio', 'qwen/qwen3-8b@q4_k_m')).toBe(true)
    expect(validLocalModelId('ollama', 'qwen/qwen3-8b@q4_k_m')).toBe(false)
    expect(validLocalModelId('ollama', 'model@sha256:abc')).toBe(false)

    expect(validProfileModel('studio', 'qwen/qwen3-8b')).toBe(true)
    expect(validProfileModel('ollama', 'qwen/qwen3-8b:latest')).toBe(true)
    expect(validProfileModel('codex', 'qwen/qwen3-8b')).toBe(false)
    expect(validProfileModel('claude', 'qwen/qwen3-8b')).toBe(false)
    expect(validProfileModel('codex', 'sonnet[1m]')).toBe(true)
    expect(parseProfileModel('studio', '  qwen/qwen3-8b  ')).toBe('qwen/qwen3-8b')
    expect(() => parseProfileModel('studio', '../qwen3-8b')).toThrow('Ungültige Modellkennung')
  })

  it('erkennt mehrere gleichzeitig geladene LM-Studio-Modelle und -Instanzen eindeutig', async () => {
    const remote = { remote_host: 'cloud' }
    const models = [
      {
        type: 'llm',
        key: 'qwen/qwen3-8b',
        loaded_instances: [{ id: 'qwen/qwen3-8b' }, { id: 'qwen/qwen3-8b:2' }],
      },
      {
        type: 'llm',
        key: 'google/gemma-4-26b-a4b',
        loaded_instances: [{ id: 'google/gemma-4-26b-a4b' }],
      },
      {
        type: 'llm',
        key: 'deepseek-r1',
        loaded_instances: [{ id: 'deepseek-r1' }, { id: 'qwen/qwen3-8b' }],
      },
      { type: 'llm', key: 'qwen/unloaded', loaded_instances: [] },
      { type: 'embedding', key: 'org/embed', loaded_instances: [{ id: 'org/embed' }] },
      { type: 'llm', key: 'org/remote', ...remote, loaded_instances: [{ id: 'org/remote' }] },
      { type: 'llm', key: 'org/remote2', loaded_instances: [{ id: 'org/remote2', ...remote }] },
      {
        type: 'llm',
        key: 'org/bad',
        loaded_instances: [
          { id: '../bad' },
          { id: 'org/bad:1', ...remote },
          { id: 'qwen/qwen3-8b@q4_k_m' },
        ],
      },
    ]
    const calls = stubFetch((call) => {
      expect(call.origin).toBe('http://127.0.0.1:1234')
      if (call.path === '/api/v1/models') return Response.json({ models })
      throw Error('Unerwarteter Pfad: ' + call.path)
    })
    const found = await discover('studio')
    const names = found.map((model) => model.name)
    expect(names).toEqual(
      [
        'qwen/qwen3-8b',
        'qwen/qwen3-8b:2',
        'google/gemma-4-26b-a4b',
        'deepseek-r1',
        'qwen/qwen3-8b@q4_k_m',
      ].sort((a, b) => a.localeCompare(b)),
    )
    expect(new Set(names).size).toBe(names.length)
    expect(found.every((model) => model.levels.length === 0)).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      origin: 'http://127.0.0.1:1234',
      path: '/api/v1/models',
      method: 'GET',
      redirect: 'error',
    })
    expect(calls[0].headers.get('connection')).toBe('close')
    expect(calls.some((call) => /load|unload|download/.test(call.path))).toBe(false)
  })

  it('erkennt Ollama-Modelle mit Namensraum und prüft jeden Namen nur über /api/show', async () => {
    const tags = {
      models: [
        { name: 'qwen/qwen3-8b', size: 10 },
        { name: 'qwen/qwen3-8b:latest', size: 10 },
        { name: 'hf.co/team/repo:q4_k_m', size: 10 },
        { name: 'organizer/model:8b', size: 10 },
        { name: '../evil', size: 10 },
        { name: 'cloud/model:latest', size: 10 },
        { name: 'remote/model', size: 10, remote_host: 'cloud' },
        { name: 'zero/model', size: 0 },
        { name: 'bad/model', size: 10 },
        { name: 'notext/model', size: 10 },
      ],
    }
    const inspected: string[] = []
    const calls = stubFetch((call) => {
      expect(call.origin).toBe('http://127.0.0.1:11434')
      if (call.path === '/api/tags') return Response.json(tags)
      if (call.path === '/api/show') {
        const name = String(call.body.model)
        inspected.push(name)
        if (name === 'bad/model')
          return Response.json({ ...info, details: { format: 'safetensors' } })
        if (name === 'notext/model') return Response.json({ ...info, capabilities: ['embedding'] })
        return Response.json({
          ...info,
          thinking: { values: name.startsWith('qwen/') ? [true, false] : ['low', 'high'] },
        })
      }
      throw Error('Unerwarteter Pfad: ' + call.path)
    })
    const found = await discover('ollama')
    const expectedNames = [
      'hf.co/team/repo:q4_k_m',
      'organizer/model:8b',
      'qwen/qwen3-8b',
      'qwen/qwen3-8b:latest',
    ]
    expect(found.map((model) => model.name)).toEqual(
      expectedNames.sort((a, b) => a.localeCompare(b)),
    )
    const expectedInspected = [...expectedNames, 'bad/model', 'notext/model'].sort((a, b) =>
      a.localeCompare(b),
    )
    expect(inspected.sort((a, b) => a.localeCompare(b))).toEqual(expectedInspected)
    expect(found.find((model) => model.name === 'qwen/qwen3-8b')?.levels).toEqual([true, false])
    expect(found.find((model) => model.name === 'organizer/model:8b')?.levels).toEqual([
      'low',
      'high',
    ])
    expect(
      calls.filter((call) => call.path === '/api/show').every((call) => call.method === 'POST'),
    )
    expect(calls.every((call) => call.redirect === 'error')).toBe(true)
    expect(calls.some((call) => /pull|download/.test(call.path))).toBe(false)
  })

  it('speichert, exportiert und importiert lokale Profile mit Schrägstrich, andere Anbieter bleiben streng', () => {
    const action = (provider: Provider, model: string) => ({
      type: 'agent' as const,
      name: 'Lokal',
      position: null,
      provider,
      instructions: '',
      model,
    })
    for (const [provider, model] of [
      ['studio', 'qwen/qwen3-8b'],
      ['studio', 'qwen/qwen3-8b@q4_k_m:2'],
      ['ollama', 'qwen/qwen3-8b:latest'],
      ['ollama', 'hf.co/team/repo:q4_k_m'],
    ] as const)
      expect(teamAction.safeParse(action(provider, model)).success).toBe(true)
    for (const provider of ['codex', 'claude', 'openai', 'anthropic'] as const)
      expect(teamAction.safeParse(action(provider, 'qwen/qwen3-8b')).success).toBe(false)
    for (const model of ['../boese', 'qwen//qwen3-8b', 'qwen/qwen3-cloud', 'qwen/qwen3-8b\\x'])
      for (const provider of ['studio', 'ollama'] as const)
        expect(teamAction.safeParse(action(provider, model)).success).toBe(false)

    const db = store()
    const pos = position(db)
    const ids = db.team.save({
      type: 'import-profiles',
      profiles: [
        { name: 'Studio', provider: 'studio', instructions: '', model: 'qwen/qwen3-8b' },
        {
          name: 'Ollama',
          provider: 'ollama',
          instructions: 'lokal',
          model: 'qwen/qwen3-8b:latest',
        },
      ],
    })
    const agents = db.team.list().agents
    expect(agents.filter((agent) => ids.includes(agent.id))).toMatchObject([
      { name: 'Ollama', provider: 'ollama', model: 'qwen/qwen3-8b:latest' },
      { name: 'Studio', provider: 'studio', model: 'qwen/qwen3-8b' },
    ])
    const exported = profileExport(agents, true)
    expect(parseProfiles(exported).find((profile) => profile.name === 'Studio')?.model).toBe(
      'qwen/qwen3-8b',
    )
    expect(parseProfiles(exported).find((profile) => profile.name === 'Ollama')?.model).toBe(
      'qwen/qwen3-8b:latest',
    )
    expect(() =>
      parseProfiles(
        JSON.stringify({
          format: 'nexus-profiles-1',
          profiles: [{ name: 'CLI', provider: 'codex', model: 'qwen/qwen3-8b' }],
        }),
      ),
    ).toThrow('Ungültige')
    expect(() =>
      db.team.save({
        type: 'import-profiles',
        profiles: [{ name: 'CLI', provider: 'codex', instructions: '', model: 'qwen/qwen3-8b' }],
      }),
    ).toThrow()
    const single = db.team.save({
      type: 'agent',
      name: 'Einzel',
      provider: 'studio',
      position: pos,
      instructions: '',
      model: 'qwen/qwen3-8b@q4_k_m',
    })
    expect(db.team.list().agents.find((agent) => agent.id === single)?.model).toBe(
      'qwen/qwen3-8b@q4_k_m',
    )
    expect(() =>
      db.team.save({
        type: 'agent',
        name: 'Boese',
        provider: 'studio',
        position: pos,
        instructions: '',
        model: '../boese',
      }),
    ).toThrow('Ungültige Modellkennung')
    expect(db.team.list().agents.find((agent) => agent.name === 'Boese')).toBeUndefined()
  })

  it('validiert im Onboarding und in den Fähigkeiten mit derselben lokalen Regel', () => {
    expect(problems(draftWith('studio', 'qwen/qwen3-8b'), { agents: [] })).toEqual([])
    expect(problems(draftWith('ollama', 'qwen/qwen3-8b:latest'), { agents: [] })).toEqual([])
    const invalidLocal = problems(draftWith('studio', '../fremd'), { agents: [] })
    expect(invalidLocal).toMatchObject([{ step: 'team', key: 'dev', field: 'model' }])
    expect(invalidLocal[0].text).toContain('Ungültige lokale Modellkennung')
    expect(problems(draftWith('codex', 'qwen/qwen3-8b'), { agents: [] })).toMatchObject([
      { step: 'team', key: 'dev', field: 'model' },
    ])

    const db = store()
    const applied = db.onboarding.act({
      type: 'apply',
      draft: draftWith('studio', 'qwen/qwen3-8b'),
    })
    expect(applied.applied?.agents).toBe(1)
    expect(db.team.list().agents.find((agent) => agent.name === 'Nora')).toMatchObject({
      provider: 'studio',
      model: 'qwen/qwen3-8b',
    })

    const status = {
      ready: true,
      label: '2 lokal',
      version: '',
      models: [
        { name: 'qwen/qwen3-8b', levels: [false, true] },
        { name: 'qwen/qwen3-8b:2', levels: [] },
      ],
    }
    expect(capabilities('studio', status, 'qwen/qwen3-8b')).toMatchObject({
      available: true,
      levels: [false, true],
    })
    expect(capabilities('studio', status, 'qwen/qwen3-8b:2').available).toBe(true)
    expect(
      capabilities(
        'studio',
        { ...status, models: [{ name: 'qwen/qwen3.5-8b', levels: [] }] },
        'qwen/qwen3-8b',
      ).available,
    ).toBe(false)
  })

  it('führt eine Schrägstrich-Kennung vom Profil über Harness und Providers bis in den JSON-Auftrag', async () => {
    const calls = stubFetch((call) => {
      if (call.origin !== 'http://127.0.0.1:1234') throw Error('Fremder Ursprung: ' + call.origin)
      if (call.path === '/api/v1/models' && call.method === 'GET')
        return Response.json({
          models: [{ type: 'llm', loaded_instances: [{ id: 'qwen/qwen3-8b' }] }],
        })
      if (call.path === '/v1/chat/completions' && call.method === 'POST') {
        expect(call.body).toMatchObject({ model: 'qwen/qwen3-8b', stream: true })
        return new Response(sseReply('Antwort', 14), { status: 200 })
      }
      throw Error('Unerwarteter Aufruf: ' + call.method + ' ' + call.path)
    })
    const db = store()
    const pos = position(db)
    const id = db.team.save({
      type: 'agent',
      name: 'Lokal',
      provider: 'studio',
      position: pos,
      instructions: 'Kurz',
      model: 'qwen/qwen3-8b',
    })
    const providers = new Providers(process.cwd())
    let finish!: () => void
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    const seen: (string | undefined)[] = []
    const harness = new Harness(
      db,
      (p, prompt, signal, publish, model, report, level) => {
        seen.push(model)
        return providers.invoke(p, prompt, signal, publish, model, report, level)
      },
      () => {
        if (!harness.active) finish()
      },
      () => true,
    )
    const request: Request = {
      author: 'studio',
      mode: 'direct',
      prompt: 'Test',
      agents: { studio: id },
    }
    harness.start(request, () => true)
    await done
    const run = db.runs()[0]
    expect(run.state).toBe('done')
    expect(seen).toEqual(['qwen/qwen3-8b'])
    expect(db.messages(run.id).at(-1)?.body).toBe('Antwort')
    expect(db.usage.recent()[0]).toMatchObject({
      provider: 'studio',
      model: 'qwen/qwen3-8b',
      state: 'beendet',
      tokens: 14,
    })
    expect(calls.filter((call) => call.path === '/v1/chat/completions')).toHaveLength(1)
    expect(calls.filter((call) => call.path === '/api/v1/models')).toHaveLength(1)
    expect(calls.some((call) => /load|unload|download/.test(call.path))).toBe(false)
  })

  it('ruft mehrere gleichzeitig geladene LM-Studio-Modelle exakt und parallel auf', async () => {
    const models = [
      {
        type: 'llm',
        key: 'qwen/qwen3-8b',
        loaded_instances: [{ id: 'qwen/qwen3-8b' }, { id: 'qwen/qwen3-8b:2' }],
      },
      {
        type: 'llm',
        key: 'google/gemma-4-26b-a4b',
        loaded_instances: [{ id: 'google/gemma-4-26b-a4b' }],
      },
    ]
    const calls = stubFetch((call) => {
      if (call.path === '/api/v1/models') return Response.json({ models })
      if (call.path === '/v1/chat/completions') {
        const text =
          call.body.model === 'qwen/qwen3-8b'
            ? 'Erste'
            : call.body.model === 'qwen/qwen3-8b:2'
              ? 'Zweite'
              : 'Dritte'
        return new Response(sseReply(text), { status: 200 })
      }
      throw Error('Unerwarteter Pfad: ' + call.path)
    })
    const signal = new AbortController().signal
    const answers = await Promise.all([
      localChat('studio', 'qwen/qwen3-8b', 'A', signal, () => {}),
      localChat('studio', 'qwen/qwen3-8b:2', 'B', signal, () => {}),
      localChat('studio', 'google/gemma-4-26b-a4b', 'C', signal, () => {}),
    ])
    expect(answers).toEqual(['Erste', 'Zweite', 'Dritte'])
    const requested = calls
      .filter((call) => call.path === '/v1/chat/completions')
      .map((call) => call.body.model)
      .sort()
    expect(requested).toEqual(['google/gemma-4-26b-a4b', 'qwen/qwen3-8b', 'qwen/qwen3-8b:2'].sort())
    expect(calls.filter((call) => call.path === '/api/v1/models')).toHaveLength(3)
  })

  it('lehnt verschwundene LM-Studio-Modelle ohne Fuzzy-Aufruf ab und akzeptiert nur das neue Modell', async () => {
    let models = [
      { type: 'llm', key: 'qwen/qwen3-8b', loaded_instances: [{ id: 'qwen/qwen3-8b' }] },
    ]
    const calls = stubFetch((call) => {
      if (call.path === '/api/v1/models') return Response.json({ models })
      if (call.path === '/v1/chat/completions') return new Response(sseReply('OK'), { status: 200 })
      throw Error('Unerwarteter Pfad: ' + call.path)
    })
    const signal = new AbortController().signal
    expect(await localChat('studio', 'qwen/qwen3-8b', 'A', signal, () => {})).toBe('OK')
    models = [
      {
        type: 'llm',
        key: 'google/gemma-4-26b-a4b',
        loaded_instances: [{ id: 'google/gemma-4-26b-a4b' }],
      },
    ]
    await expect(localChat('studio', 'qwen/qwen3-8b', 'B', signal, () => {})).rejects.toThrow(
      'Lokales Modell nicht verfügbar',
    )
    expect(calls.filter((call) => call.path === '/v1/chat/completions')).toHaveLength(1)
    expect(calls.at(-1)?.path).toBe('/api/v1/models')
    expect(await localChat('studio', 'google/gemma-4-26b-a4b', 'C', signal, () => {})).toBe('OK')
    expect(
      calls.filter((call) => call.path === '/v1/chat/completions').map((call) => call.body.model),
    ).toEqual(['qwen/qwen3-8b', 'google/gemma-4-26b-a4b'])
  })

  it('behandelt geänderte LM-Studio-Instanzkennungen als neues Modell und aktualisiert das Profil', async () => {
    let models = [
      { type: 'llm', key: 'qwen/qwen3-8b', loaded_instances: [{ id: 'qwen/qwen3-8b' }] },
    ]
    const calls = stubFetch((call) => {
      if (call.path === '/api/v1/models') return Response.json({ models })
      if (call.path === '/v1/chat/completions') return new Response(sseReply('OK'), { status: 200 })
      throw Error('Unerwarteter Pfad: ' + call.path)
    })
    const db = store()
    const pos = position(db)
    const id = db.team.save({
      type: 'agent',
      name: 'Lokal',
      provider: 'studio',
      position: pos,
      instructions: '',
      model: 'qwen/qwen3-8b',
    })
    const signal = new AbortController().signal
    expect(await localChat('studio', 'qwen/qwen3-8b', 'A', signal, () => {})).toBe('OK')
    models = [{ type: 'llm', key: 'qwen/qwen3-8b', loaded_instances: [{ id: 'qwen/qwen3-8b:2' }] }]
    const status = { ready: true, label: '1 lokal', version: '', models: await discover('studio') }
    expect(capabilities('studio', status, 'qwen/qwen3-8b').available).toBe(false)
    expect(capabilities('studio', status, 'qwen/qwen3-8b:2').available).toBe(true)
    await expect(localChat('studio', 'qwen/qwen3-8b', 'B', signal, () => {})).rejects.toThrow(
      'Lokales Modell nicht verfügbar',
    )
    expect(calls.filter((call) => call.path === '/v1/chat/completions')).toHaveLength(1)
    db.team.save({
      type: 'agent',
      id,
      name: 'Lokal',
      provider: 'studio',
      position: pos,
      instructions: '',
      model: 'qwen/qwen3-8b:2',
    })
    expect(db.team.list().agents.find((agent) => agent.id === id)?.model).toBe('qwen/qwen3-8b:2')
    expect(await localChat('studio', 'qwen/qwen3-8b:2', 'C', signal, () => {})).toBe('OK')
  })

  it('behandelt verschwundene und geänderte Ollama-Kennungen ohne Fuzzy-Aufruf', async () => {
    let tags = { models: [{ name: 'qwen/qwen3-8b:latest', size: 10 }] }
    const chatModels: string[] = []
    stubFetch((call) => {
      if (call.path === '/api/tags') return Response.json(tags)
      if (call.path === '/api/show') return Response.json(info)
      if (call.path === '/api/chat') {
        chatModels.push(String(call.body.model))
        return new Response(
          ollamaLine({ message: { role: 'assistant', content: 'OK' } }) +
            ollamaLine({
              message: { content: '' },
              done: true,
              prompt_eval_count: 1,
              eval_count: 1,
            }),
          { status: 200 },
        )
      }
      throw Error('Unerwarteter Pfad: ' + call.path)
    })
    const signal = new AbortController().signal
    expect(await localChat('ollama', 'qwen/qwen3-8b:latest', 'A', signal, () => {})).toBe('OK')
    tags = { models: [{ name: 'qwen/qwen3.5-8b:latest', size: 10 }] }
    await expect(
      localChat('ollama', 'qwen/qwen3-8b:latest', 'B', signal, () => {}),
    ).rejects.toThrow('Lokales Modell nicht verfügbar')
    expect(chatModels).toEqual(['qwen/qwen3-8b:latest'])
    expect(await localChat('ollama', 'qwen/qwen3.5-8b:latest', 'C', signal, () => {})).toBe('OK')
    expect(chatModels).toEqual(['qwen/qwen3-8b:latest', 'qwen/qwen3.5-8b:latest'])
  })
})
