import assert from 'node:assert/strict'
import { startMock } from '../server/local.mjs'
const m = await startMock()
try {
  const { db, runtime } = m
  const request = async (path, status, method = 'GET', key, data) => {
    const res = await runtime.dispatchFetch('http://127.0.0.1' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(key && { Authorization: 'Bearer ' + key }) },
      body: data && JSON.stringify(data),
    })
    assert.equal(res.status, status, path.split('/')[1] + ' ' + method)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    return res.json()
  }
  const step = { code: 200, body: '{"ok":true}', delay: 0 }
  const create = (steps, status = 201) =>
    request('/api/mock', status, 'POST', null, { path: '/orders', method: 'GET', steps })
  await create([{ ...step, body: '{"a":1,"a":2}' }], 400)
  await create([{ ...step, body: JSON.stringify('测'.repeat(21845)) }], 413)
  await create([{ ...step, delay: 10001 }], 400)
  const data = await create([{ ...step, delay: 10000, body: JSON.stringify('a'.repeat(65534)) }])
  await request('/api/mock/' + data.id, 200, 'DELETE', data.manager)
  const { id, manager, caller, expires } = await create([
    { ...step, code: 503, body: '1', delay: 80 },
    { ...step, code: 201, body: '2' },
    step,
  ])
  const url = '/m/' + id + '/orders',
    admin = '/api/mock/' + id
  const call = (status = 200) => request(url, status, 'GET', caller)
  const info = () => request(admin, 200, 'GET', manager)
  assert(Math.abs(expires - Date.now() - 86400000) < 5000)
  await request(url, 403)
  await request(url, 403, 'GET', manager)
  await request(admin, 403, 'DELETE', caller)
  await request(admin, 403, 'GET', caller)
  await request(url + 'x', 403, 'GET', caller)
  await request(url, 405, 'POST', caller)
  assert.equal((await info()).logs.length, 0)
  const now = Date.now()
  assert.equal(await call(503), 1)
  assert(Date.now() - now >= 75)
  assert.equal(await call(201), 2)
  const delta = await request(admin + '?after=1', 200, 'GET', manager)
  assert.deepEqual(
    delta.logs.map((x) => x.seq),
    [2],
  )
  assert(!('steps' in delta))
  await request(admin + '?after=-1', 400, 'GET', manager)
  await request(admin + '?state=paused', 403, 'PATCH', caller)
  await request(admin + '?state=paused', 200, 'PATCH', manager)
  await call(423)
  assert.equal((await info()).logs.length, 2)
  await request(admin + '?state=active', 200, 'PATCH', manager)
  assert.deepEqual(await call(), { ok: true })
  // Simulate accepted calls from another edge, outside this process's limiter.
  await db.batch(
    Array.from({ length: 27 }, (_, i) =>
      db.prepare('INSERT INTO calls VALUES(?,?,?)').bind(id, i + 4, Date.now()),
    ),
  )
  const throttled = await call(429)
  assert.match(throttled.error, /频繁/)
  assert.equal((await info()).logs.length, 30)
  await db.prepare('UPDATE calls SET at=at-11000 WHERE mock=?').bind(id).run()
  // Seed earlier calls outside the burst under test.
  await db.batch(
    Array.from({ length: 62 }, (_, i) =>
      db.prepare('INSERT INTO calls(mock,seq,at) VALUES (?,?,?)').bind(id, i + 31, Date.now() - 11000),
    ),
  )
  const results = await Promise.all(
    Array.from({ length: 12 }, async () => {
      const res = await runtime.dispatchFetch('http://127.0.0.1' + url, {
        headers: { Authorization: 'Bearer ' + caller },
      })
      await res.text()
      return res.status
    }),
  )
  assert.deepEqual(results.sort(), [...Array(8).fill(200), ...Array(4).fill(429)])
  const row = await info()
  assert.deepEqual(
    row.logs.map((x) => x.seq),
    Array.from({ length: 100 }, (_, i) => i + 1),
  )
  assert(!JSON.stringify(row).includes(caller))
  await db
    .prepare('UPDATE mocks SET expires=? WHERE id=?')
    .bind(Date.now() - 1, id)
    .run()
  await call(410)
  await db.prepare('UPDATE calls SET at=1 WHERE mock=? AND seq=1').bind(id).run()
  assert.equal((await info()).logs[0].seq, 2)
  await m.clean()
  assert.equal((await db.prepare('SELECT count(*) AS n FROM calls').first()).n, 99)
  await request(admin, 200, 'DELETE', manager)
  await call(403)
  assert.equal((await db.prepare('SELECT count(*) AS n FROM calls').first()).n, 0)
  const expired = await create([step])
  await db.prepare('UPDATE mocks SET expires=1 WHERE id=?').bind(expired.id).run()
  await m.clean()
  assert.equal((await db.prepare('SELECT count(*) AS n FROM mocks').first()).n, 0)
  const fresh = await create([step])
  const adminUrl = '/api/mock/' + fresh.id
  const visit = () => request(adminUrl + '?after=0', 200, 'GET', fresh.manager)
  for (let i = 0; i < 20; i++) await visit()
  const throttle = await request(adminUrl, 429, 'GET', fresh.manager)
  assert.match(throttle.error, /频繁/)
  await request(adminUrl, 200, 'DELETE', fresh.manager)
  const demo = await create([step])
  const today = Math.floor(Date.now() / 86400000)
  await db.prepare('UPDATE usage_daily SET used=24998,created=100 WHERE day=?').bind(today).run()
  await create([step], 429)
  const burst = await Promise.all(
    Array.from({ length: 6 }, async () => {
      const res = await runtime.dispatchFetch('http://127.0.0.1/m/' + demo.id + '/orders', {
        headers: { Authorization: 'Bearer ' + demo.caller },
      })
      await res.text()
      return res.status
    }),
  )
  assert.deepEqual(burst.sort(), [200, 200, 429, 429, 429, 429])
  assert.equal((await db.prepare('SELECT count(*) AS n FROM calls').first()).n, 2)
  const exhausted = await request('/api/mock/' + demo.id, 429, 'GET', demo.manager)
  assert.equal(exhausted.usage.used, 25000)
  await request('/api/mock/' + demo.id, 200, 'DELETE', demo.manager)
  console.log(
    'PASS incremental reads, pause, resume, manager throttle, creation cap, concurrent budget and emergency deletion',
  )
  console.log(
    'PASS Worker + D1: validation, key isolation, delay, concurrency, quota, expiry, retention, deletion',
  )
} finally {
  await m.close()
}
