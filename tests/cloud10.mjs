// Explicit opt-in only. Uses the preview's fixed upstream and synthetic data.
import assert from 'node:assert/strict'

const base = 'http://127.0.0.1:4518'
const target = new URL(process.argv[2])
assert(target.protocol === 'https:' && target.origin === process.argv[2])
const rule = {
  method: 'POST',
  path: '/orders',
  steps: [503, 503, 201].map((code, index) => ({
    code,
    delay: 0,
    body: JSON.stringify({ step: index + 1 }),
  })),
}
const client = { 'X-TestDock-Client': 'preview' }
const auth = (key) => ({ Authorization: 'Bearer ' + key })
const send = async (url, method, headers, data) => {
  const response = await fetch(url, {
    method,
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    body: data && JSON.stringify(data),
  })
  const seq = Number(response.headers.get('x-mock-sequence'))
  const text = await response.text()
  return {
    origin: response.headers.get('x-testdock-origin'),
    status: response.status,
    seq,
    data: response.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : null,
  }
}
const json = { 'Content-Type': 'application/json' }
const create = base + '/api/mock'
for (const [url, headers] of [
  [target.origin + '/api/mock', json],
  [create, json],
  [create, { ...json, ...client, Origin: 'https://example.invalid' }],
]) {
  assert.equal((await send(url, 'POST', headers, {})).status, 403)
}
const result = await send(create, 'POST', { ...client, ...json }, rule)
assert.equal(result.status, 201)
const { id, manager, caller } = result.data
const endpoint = target.origin + '/m/' + id + rule.path
const api = create + '/' + id
const manage = (method = 'GET', query = '') => send(api + query, method, { ...client, ...auth(manager) })
const call = () => send(endpoint, 'POST', auth(caller))
try {
  assert.equal(result.origin, target.origin)
  assert.equal((await send(endpoint, 'POST', auth(manager))).status, 403)
  assert.equal((await send(api, 'GET', { ...client, ...auth(caller) })).status, 403)
  assert.equal((await send(endpoint, 'GET', auth(caller))).status, 405)
  assert.equal((await manage('PATCH', '?state=paused')).status, 200)
  assert.equal((await call()).status, 423)
  assert.equal((await manage('PATCH', '?state=active')).status, 200)
  const calls = await Promise.all([call(), call(), call()])
  assert.deepEqual(
    calls.sort((a, b) => a.seq - b.seq).map((x) => [x.seq, x.status, x.data?.step]),
    [
      [1, 503, 1],
      [2, 503, 2],
      [3, 201, 3],
    ],
  )
  const delta = (await manage('GET', '?after=1')).data
  assert.deepEqual(
    delta.logs.map((x) => x.seq),
    [2, 3],
  )
  assert(!('steps' in delta))
  assert(delta.logs.every((row) => Object.keys(row).sort().join(',') === 'at,seq'))
  console.log('PASS cloud origin, roles, controls, concurrent sequence, incremental history')
} finally {
  assert.equal((await manage('DELETE')).status, 200)
}
assert.equal((await call()).status, 403)
console.log('PASS cloud revocation')
