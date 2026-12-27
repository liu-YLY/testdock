// Only run against isolated loopback servers. Each simulated client loads the app
// and sends one real HTTP request. No external URL or production data is accepted.
import { preview } from 'vite'
import assert from 'node:assert/strict'

async function wave(users, addresses) {
  const server = await preview({ mode: 'test', preview: { port: 0, host: '127.0.0.1' } })
  const base = 'http://127.0.0.1:' + server.httpServer.address().port
  const auth = (key) => ({ Authorization: 'Bearer ' + key })
  const burst = addresses === 1
  const rules = []
  try {
    for (let i = 0; i < addresses; i++) {
      const path = '/orders/' + i
      const steps = [503, 202, 200].map((code, step) => ({
        code,
        delay: step === 0 ? 30 : 0,
        body: JSON.stringify({ i, step }),
      }))
      const res = await fetch(base + '/api/mock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: 'POST', path, steps }),
      })
      assert.equal(res.status, 201)
      const { id, manager, caller } = await res.json()
      rules.push({ steps, manager, caller, api: base + '/api/mock/' + id, url: base + '/m/' + id + path })
    }
    const clients = rules.map(() => [])
    const times = []
    let rejected = 0
    const start = performance.now()
    await Promise.all(
      Array.from({ length: users }, async (_, n) => {
        const staticRes = await fetch(base + '/')
        assert(staticRes.ok && (await staticRes.text()).includes('TestDock'))
        const idx = n % addresses
        const rule = rules[idx]
        const t = performance.now()
        const res = await fetch(rule.url, { method: 'POST', headers: auth(rule.caller), body: 'sample-' + n })
        const body = await res.text()
        times.push(performance.now() - t)
        if (burst && res.status === 429) {
          assert.equal(res.headers.get('X-Mock-Sequence'), null)
          assert.equal(res.headers.get('Retry-After'), '10')
          rejected++
          return
        }
        const seq = Number(res.headers.get('X-Mock-Sequence'))
        assert(seq >= 1)
        const step = rule.steps[Math.min(seq - 1, rule.steps.length - 1)]
        assert.equal(res.status, step.code)
        assert.equal(body, step.body)
        clients[idx].push(seq)
      }),
    )
    const elapsed = Math.round(performance.now() - start)
    for (const [i, rule] of rules.entries()) {
      const expected = Array.from({ length: clients[i].length }, (_, n) => n + 1)
      assert.deepEqual(
        clients[i].sort((a, b) => a - b),
        expected,
      )
      const logs = await fetch(rule.api + '?after=0', { headers: auth(rule.manager) })
      assert.equal(logs.status, 200)
      const data = await logs.json()
      assert.deepEqual(
        data.logs.map((x) => x.seq),
        expected,
      )
      assert(!('steps' in data))
      assert(data.logs.every((x) => Object.keys(x).sort().join(',') === 'at,seq'))
    }
    assert.equal(clients.flat().length + rejected, users)
    if (burst) assert(rejected > 0 && rejected < users)
    else assert.equal(rejected, 0)
    times.sort((a, b) => a - b)
    console.log(
      'PASS',
      JSON.stringify({
        users,
        addresses,
        served: users - rejected,
        throttled: rejected,
        p95ms: Math.round(times[Math.ceil(0.95 * users) - 1]),
        elapsedMs: elapsed,
      }),
    )
  } finally {
    await server.close()
  }
}
for (const users of [10, 50, 100]) await wave(users, 5)
await wave(100, 1)
