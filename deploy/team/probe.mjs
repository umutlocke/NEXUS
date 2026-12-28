import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const [endpoint, dir, phase] = process.argv.slice(2)
const url = endpoint + '/v1/team'
const call = (index, command) =>
  fetch(url, {
    method: 'POST',
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + readFileSync(dir + '/nexus-access-' + index + '.key', 'utf8'),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  })
assert.equal((await fetch(endpoint + '/healthz')).status, 404)
assert.equal((await fetch(url)).status, 404)
assert.equal(
  (
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
  ).status,
  401,
)
if (phase === 'write') {
  const created = await call(1, { action: 'post', id: randomUUID(), text: 'Probe' })
  assert.equal(created.status, 200)
}
const other = await call(2, { action: 'read' })
assert.equal(other.status, 200)
const state = await other.json()
assert.equal(state.messages[0].text, 'Probe')
assert.equal(state.messages[0].author, 'Ada')
assert.equal(state.me.name, 'Bob')
console.log('HTTPS und getrennte Zugänge OK', phase)
