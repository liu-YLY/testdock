import assert from 'node:assert/strict'
import { startMock } from '../server/local.mjs'
const service = await startMock()
try {
  const { db, runtime } = service
  const body = JSON.stringify({
    method: 'GET',
    path: '/status',
    steps: [{ code: 429, delay: 0, body: '{"queued":true}' }],
  })
  const create = (host, origin) =>
    runtime.dispatchFetch('http://' + host + '/api/mock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
      body,
    })
  for (const response of [
    await create('example.invalid'),
    await create('127.0.0.1', 'https://example.invalid'),
  ]) {
    assert.equal(response.status, 403)
    await response.text()
  }
  assert.equal(await db.prepare('SELECT count(*) FROM usage_daily').first('count(*)'), 0)
  let first
  for (let i = 0; i < 11; i++) {
    const res = await create('127.0.0.1')
    const value = await res.json()
    if (!i) first = value
    assert.equal(res.status, i === 10 ? 429 : 201)
    if (i === 10) assert.equal(res.headers.get('retry-after'), '60')
  }
  const { caller, manager, id } = first
  const call = (path, key, method = 'GET') =>
    runtime.dispatchFetch('http://127.0.0.1' + path, { method, headers: { Authorization: 'Bearer ' + key } })
  for (let n = 1; n <= 31; n++) {
    const res = await call('/m/' + id + '/status', caller)
    assert.equal(res.status, 429)
    assert.equal(res.headers.get('X-Mock-Sequence'), n <= 30 ? String(n) : null)
    if (n > 30) assert.equal(res.headers.get('Retry-After'), '10')
    await res.text()
  }
  const before = await db.prepare('SELECT used FROM usage_daily').first('used')
  for (let n = 0; n < 10; n++) {
    const denied = await call('/api/mock/' + id, caller, 'DELETE')
    assert.equal(denied.status, 403)
    await denied.text()
  }
  const admin = await call('/api/mock/' + id, manager, 'DELETE')
  assert.equal(admin.status, 200)
  await admin.text()
  assert.equal(await db.prepare('SELECT used FROM usage_daily').first('used'), before)
  assert.equal(before, 40)
  console.log(
    'PASS denied host and origin, create 10+1, business 429 vs throttle 429, wrong keys cannot spend manager bucket',
  )
} finally {
  await service.close()
}
