// Prüft mit der installierten Codex-CLI, dass keine Dateiwerkzeuge erreichbar sind.
// Ein lokaler Testserver ersetzt das Modell. Leeres CODEX_HOME, keine Anmeldung, kein Kontingent.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const { command, parse } = require('../dist/core/providers.js')
const { cliArgs, codexLocks } = require('../dist/core/cli-contract.js')
const { locateCli } = require('../dist/core/cli-location.js')

const file = await locateCli('codex', process.cwd())
if (!file) throw Error('Codex-CLI nicht gefunden.')
const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'nexus-codex-tools-')))
const home = join(root, 'home')
const cwd = join(root, 'cli')
const picture = join(root, 'privat.png')
const pixel =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
for (const dir of [home, cwd]) mkdirSync(dir)
writeFileSync(picture, Buffer.from(pixel, 'base64'))
process.env.CODEX_HOME = home

// Das Skript läuft im Werkzeug „exec“ aktueller Codex-Modelle.
const script = `text('WERKZEUGE ' + ALL_TOOLS.map((t) => t.name).join(' '))
try { text(JSON.stringify(await tools.view_image({ path: ${JSON.stringify(picture)} }))) }
catch (e) { text('GESPERRT ' + e) }`

async function run(args) {
  const requests = []
  const server = createServer((request, response) => {
    const chunks = []
    request.on('data', (chunk) => chunks.push(chunk))
    request.on('end', () => {
      if (request.method !== 'POST' || !request.url.endsWith('/responses'))
        return response.writeHead(404).end()
      requests.push(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      const id = 'r' + requests.length
      const item =
        requests.length === 1
          ? { type: 'custom_tool_call', id: 'c1', call_id: 'c1', name: 'exec', input: script }
          : {
              type: 'message',
              id: 'm1',
              role: 'assistant',
              content: [{ type: 'output_text', text: 'fertig' }],
            }
      const usage = { input_tokens: 1, output_tokens: 1, total_tokens: 2 }
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      for (const event of [
        { type: 'response.created', response: { id } },
        { type: 'response.output_item.done', output_index: 0, item },
        { type: 'response.completed', response: { id, usage } },
      ])
        response.write('event: ' + event.type + '\ndata: ' + JSON.stringify(event) + '\n\n')
      response.end()
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const url = 'http://127.0.0.1:' + server.address().port + '/v1'
    const provider =
      'model_providers.test={name="test",base_url="' + url + '",wire_api="responses"}'
    const extra = ['-c', 'model_provider="test"', '-c', provider]
    const result = await command(
      file,
      [...args.slice(0, -1), ...extra, '-'],
      cwd,
      'Test',
      undefined,
      60000,
    )
    assert.equal(result.code, 0, result.err.slice(-600))
    assert.equal(requests.length, 2)
    assert.equal(parse('codex', result.out), 'fertig')
    const output = JSON.stringify(
      requests[1].input.filter((item) => item.type === 'custom_tool_call_output'),
    )
    const names = /WERKZEUGE ([\w ]*)/.exec(output)?.[1].split(' ')
    assert.ok(names, 'Werkzeugliste nicht lesbar. Neues Codex-Protokoll prüfen.')
    return { names, output }
  } finally {
    server.closeAllConnections()
    server.close()
  }
}

try {
  const list = await command(file, ['features', 'list'], cwd)
  const locks = codexLocks(list.out)
  assert.ok(locks, 'Dateisperre in dieser Codex-Version nicht verfügbar.')
  // Gegenprobe: Ohne Sperren muss derselbe Aufruf das Bild lesen, sonst beweist der Test nichts.
  const open = await run(cliArgs('codex', '', undefined, []))
  assert.ok(open.names.includes('exec_command') && open.names.includes('view_image'))
  assert.ok(open.output.includes(pixel))
  const locked = await run(cliArgs('codex', '', undefined, locks))
  assert.ok(locked.output.includes('GESPERRT') && !locked.output.includes(pixel))
  // apply_patch bleibt in Codex fest eingebaut. Schreiben verhindert die Sandbox.
  const allowed =
    /^(apply_patch|clock__\w+|goals__\w+|message_user__\w+|list_mcp_resources|list_mcp_resource_templates|read_mcp_resource)$/
  assert.deepEqual(
    locked.names.filter((name) => !allowed.test(name)),
    [],
  )
  console.log('Codex ohne Dateiwerkzeuge OK · ' + locked.names.join(', '))
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
