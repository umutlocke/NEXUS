// Artificial LM Studio for rehearsals and tests. No model, no load.
import { createServer } from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'
import { tasks } from './tasks.mjs'

/** `lms` takes the same arguments as the real command line and returns its output. */
export async function fakeStudio(port = 0, delay = 20) {
  let instance = null
  const seen = { posts: 0, active: 0, most: 0, cancelled: 0 }
  const server = createServer(async (request, response) => {
    if (request.method === 'GET')
      return response.end(
        JSON.stringify({
          models: [
            {
              type: 'llm',
              key: 'probe',
              size_bytes: 2 ** 30,
              quantization: { name: 'Q4_K_M' },
              loaded_instances: instance ? [instance] : [],
            },
          ],
        }),
      )
    let body = ''
    for await (const part of request) body += part
    const prompt = JSON.parse(body).messages[0].content
    seen.posts++
    seen.most = Math.max(seen.most, ++seen.active)
    let open = true
    response.on('close', () => {
      if (!response.writableFinished) seen.cancelled++
      open = false
      seen.active--
    })
    const send = (event) => response.write('data: ' + JSON.stringify(event) + '\n\n')
    send({ choices: [{ delta: { reasoning_content: 'denke' } }] })
    const text =
      tasks.find((t) => prompt.includes(t.prompt))?.sample ??
      (prompt.includes('Kennwort') ? 'Kennwort: Ahornblatt' : 'bereit '.repeat(20))
    // A prompt asking for a very long answer keeps writing until the caller stops it.
    for (let i = 0; open && i < (prompt.includes('sehr langen') ? 1500 : 1); i++) {
      await wait(delay)
      send({ choices: [{ delta: { content: text } }] })
    }
    if (!open) return
    send({ choices: [{ delta: {}, finish_reason: 'stop' }] })
    send({
      choices: [],
      usage: { prompt_tokens: 10, completion_tokens: 21, total_tokens: 31 },
    })
    response.end('data: [DONE]\n\n')
  })
  await new Promise((done, fail) => server.once('error', fail).listen(port, '127.0.0.1', done))
  const lms = async (...args) => {
    const value = (name) => args[args.indexOf(name) + 1]
    if (args[0] === 'unload') instance = null
    if (args[0] === 'load' && !args.includes('--estimate-only'))
      instance = {
        id: value('--identifier'),
        config: {
          context_length: Number(value('--context-length')),
          parallel: Number(value('--parallel')),
        },
      }
    return 'Probelauf'
  }
  return {
    origin: 'http://127.0.0.1:' + server.address().port,
    lms,
    seen,
    close() {
      server.closeAllConnections()
      server.close()
    },
  }
}
