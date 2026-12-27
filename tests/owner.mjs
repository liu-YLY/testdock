import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { runnerImport } from 'vite'
import { startMock } from '../server/local.mjs'
import web from '../server/site/web.mjs'
import open from '../server/site/open.mjs'
const {
  module: { default: mock },
} = await runnerImport('./server/worker.js')
const local = await startMock()
const { db } = local
const hash = (s) => createHash('sha256').update(s).digest('hex')
const random = () => randomBytes(32).toString('hex')
const admin = random(),
  pass = random(),
  guest = random().slice(0, 32)
const gate = { limit: async () => ({ success: true }) }
const backend = {
  DB: db,
  ADMIN_SHA256: hash(admin),
  MOCK_HOST: 'mock.example.org',
  MOCK_BUDGET: '2',
  ALLOW_CREATE: 'cloud',
  CALL_PREFIX: random().slice(0, 32),
  TRAFFIC_LIMIT: gate,
  CALL_LIMIT: gate,
  CREATE_LIMIT: gate,
  CONTROL_LIMIT: gate,
  READ_LIMIT: gate,
  CLEANUP: { idFromName: () => 1, get: () => ({ fetch: async () => new Response() }) },
}
const env = {
  SITE_HOST: 'site.example.org',
  MOCK_HOST: backend.MOCK_HOST,
  MOCK_ADMIN: admin,
  LOGIN_SHA256: hash(guest),
  OWNER_SHA256: hash(pass),
  SESSION_PREFIX: random().slice(0, 32),
  SESSIONS: db,
  SIGNIN_LIMIT: gate,
  MOCK: { fetch: (url, init) => mock.fetch(new Request(url, { ...init, duplex: 'half' }), backend) },
}
const base = 'https://' + env.SITE_HOST
const request = (path, cookie = '', method = 'GET', extra = {}, body, handler = web) =>
  handler.fetch(
    new Request(base + path, {
      method,
      headers: {
        Origin: base,
        Cookie: cookie,
        'X-TestDock-Client': 'site',
        'Content-Type': 'application/json',
        ...extra,
      },
      body: body && JSON.stringify(body),
    }),
    env,
  )
const session = async (res) => {
  assert.equal(res.status, 204)
  return res.headers.get('Set-Cookie').split(';')[0]
}
const login = () => request('/auth/login', '', 'POST', { 'X-TestDock-Login': guest }).then(session)
const elevate = (cookie, key = pass, handler = web) =>
  request('/auth/owner/login', cookie, 'POST', { 'X-TestDock-Login': key }, null, handler)
const demo = { path: '/orders', method: 'GET', steps: [{ code: 200, body: '{}', delay: 0 }] }
const asOwner = { 'X-TestDock-Mode': 'owner' }
const create = (cookie, hours) => request('/api/mock', cookie, 'POST', asOwner, { ...demo, hours })
const call = (address, extra = {}) =>
  mock.fetch(
    new Request('https://' + backend.MOCK_HOST + '/m/' + address.id + '/orders', {
      headers: { Authorization: 'Bearer ' + address.caller, ...extra },
    }),
    backend,
  )
const toggle = (cookie, state) => request('/auth/owner/public', cookie, 'POST', { 'X-TestDock-Public': state })
try {
  const first = await login(),
    peer = await login()
  assert.equal((await elevate('', pass)).status, 401)
  assert.equal((await elevate(peer, guest)).status, 403)
  assert.equal((await toggle(peer, 'paused')).status, 403)
  assert.equal((await request('/auth/owner/stats', peer)).status, 403)
  assert.equal(
    (await request('/api/mock', peer, 'POST', { ...asOwner, 'X-TestDock-Owner': random() }, demo)).status,
    403,
  )
  const elevated = await elevate(first)
  assert.match(elevated.headers.get('Set-Cookie'), /Max-Age=604800/)
  const owner = await session(elevated)
  assert.notEqual(owner, first)
  assert.equal((await request('/auth/session', first)).status, 401)
  assert.equal((await (await request('/auth/session', peer)).json()).owner, false)
  assert.equal((await (await request('/auth/session', owner)).json()).owner, true)
  console.log('PASS new 7-day session, old cookie revoked, no privilege from guest or forged fields')
  const normalResponse = await mock.fetch(
    new Request('https://' + backend.MOCK_HOST + '/api/mock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-TestDock-Admin': admin },
      body: JSON.stringify({ ...demo, owner: true, hours: 168 }),
    }),
    backend,
  )
  const normal = await normalResponse.json()
  assert(!normal.owner && normal.expires - Date.now() <= 86400000)
  assert.equal((await toggle(owner, 'paused')).status, 204)
  assert.equal((await call(normal, { 'X-TestDock-Owner': random() })).status, 503)
  assert.equal((await create(owner, 169)).status, 400)
  assert.equal((await create(owner, 0)).status, 400)
  const r = await create(owner, 168)
  assert.equal(r.status, 201)
  const address = await r.json()
  assert(address.owner && address.expires - Date.now() > 167 * 3600000)
  const path = '/api/mock/' + address.id
  const auth = { Authorization: 'Bearer ' + address.manager }
  assert.equal((await request(path, peer, 'GET', auth)).status, 403)
  assert.equal((await request(path, peer, 'DELETE', auth)).status, 403)
  assert.equal((await call(address)).status, 200)
  assert.equal((await toggle(owner, 'active')).status, 204)
  assert.equal((await call(normal)).status, 200)
  assert.equal((await call(normal)).status, 429)
  assert.equal((await create(owner, 1)).status, 201)
  const stamp = Date.now() - 20000
  await db.batch(
    Array.from({ length: 99 }, (_, n) =>
      db.prepare('INSERT INTO calls(mock,seq,at) VALUES(?,?,?)').bind(address.id, n + 2, stamp),
    ),
  )
  const response = await call(address)
  assert.equal(response.headers.get('X-Mock-Sequence'), '101')
  const page = await (await request(path + '?after=100', owner, 'GET', auth)).json()
  assert.deepEqual(
    page.logs.map((x) => x.seq),
    [101],
  )
  const full = await (await request(path, owner, 'GET', auth)).json()
  assert.equal(full.logs.length, 100)
  assert.equal(full.logs[0].seq, 2)
  assert.equal(full.usage.limit, null)
  const stats = await (await request('/auth/owner/stats', owner)).json()
  assert.deepEqual(
    [stats.publicUsed, stats.publicCreated, stats.created, stats.called, stats.active, stats.used],
    [2, 1, 2, 2, 2, 6],
  )
  console.log(
    'PASS public pause and budget exhaustion, independent creation, external call 101, rolling history, owner-only management and metrics',
  )
  assert.equal((await request(path, owner, 'DELETE', auth)).status, 200)
  const basic = await session(await request('/auth/owner/logout', owner, 'POST'))
  assert.equal((await request('/auth/session', owner)).status, 401)
  assert.equal((await request('/auth/owner/stats', basic)).status, 403)
  assert.equal(await db.prepare('SELECT count(*) AS n FROM owner_sessions').first('n'), 0)
  const publicOwner = await session(await elevate('', pass, open))
  assert.equal((await request('/auth/owner/stats', publicOwner, 'GET', {}, null, open)).status, 200)
  env.OWNER_SHA256 = hash(random())
  assert.equal((await request('/auth/owner/stats', publicOwner, 'GET', {}, null, open)).status, 403)
  assert.equal((await elevate(basic)).status, 403)
  console.log('PASS owner exit, public-mode login and token rotation')
} finally {
  await local.close()
}
