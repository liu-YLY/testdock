import { readFile } from 'node:fs/promises'
import { startMock } from '../server/local.mjs'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { authorizeCreate } from '../server/site/create.mjs'
import openSite from '../server/site/open.mjs'
import web from '../server/site/web.mjs'
import { budgetWarning } from '../src/serviceUsage.js'

const secret = () => randomBytes(16).toString('hex')
const password = secret()
let sent = 0
const local = await startMock()
try {
  const db = local.db
  const schema = await readFile(new URL('../server/site/session.sql', import.meta.url), 'utf8')
  await db.exec(schema.replaceAll('\n', ' ').replaceAll(';', ';\n').trim())
  await db.exec((await readFile('server/site/quota.sql', 'utf8')).replaceAll('\n', ' '))
  const env = {
    TURNSTILE: JSON.stringify({ sitekey: secret(), secret: secret() }),
    SITE_HOST: 'site.example.org',
    MOCK_HOST: 'mock.example.org',
    SESSION_PREFIX: secret(),
    SESSIONS: db,
    ASSETS: { fetch: async () => new Response('asset') },
    SIGNIN_LIMIT: { limit: async () => ({ success: true }) },
    LOGIN_SHA256: createHash('sha256').update(password).digest('hex'),
    MOCK_ADMIN: secret(),
    MOCK: {
      async fetch(url, init) {
        sent++
        const target = new URL(url)
        assert.equal(target.hostname, env.MOCK_HOST)
        assert(!init.headers.has('Cookie') && !init.headers.has('X-TestDock-Login'))
        assert(!target.searchParams.has('unrelated'))
        assert(
          init.headers.get('X-TestDock-Admin') ===
            (target.pathname.startsWith('/api/') ? env.MOCK_ADMIN : null),
        )
        return Response.json({ ok: true }, { headers: { 'Set-Cookie': 'ignored', 'X-Mock-Sequence': '1' } })
      },
    },
  }
  const base = 'https://' + env.SITE_HOST
  const run = (path, headers, method = 'GET') => web.fetch(new Request(base + path, { method, headers }), env)
  const login = (key) => run('/auth/login', { Origin: base, 'X-TestDock-Login': key }, 'POST')
  assert.equal((await login(secret())).status, 403)
  const response = await login(password)
  assert.equal(response.status, 204)
  const cookie = response.headers.get('set-cookie')
  for (const flag of ['Secure', 'HttpOnly', 'SameSite=Strict', 'Max-Age=28800']) assert(cookie.includes(flag))
  const auth = { Cookie: cookie.split(';')[0], Origin: base, 'X-TestDock-Client': 'site' }
  assert.equal((await run('/api/mock', { ...auth, Cookie: '' }, 'POST')).status, 401)
  for (const headers of [
    { ...auth, Origin: 'https://other.example.org' },
    { ...auth, 'X-TestDock-Client': '' },
  ]) {
    assert.equal((await run('/api/mock', headers, 'POST')).status, 403)
  }
  assert.equal(sent, 0)
  const probeKey = secret() + secret()
  const probe = { 'X-TestDock-Probe': probeKey }
  env.PROBE_SHA256 = createHash('sha256').update(probeKey).digest('hex')
  assert.equal((await run('/unlock', { 'X-TestDock-Probe': secret() }, 'HEAD')).status, 403)
  const healthEnv = {
    ...env,
    ASSETS: { fetch: () => new Response('<main id="root">') },
    MOCK: { fetch: () => Response.json({ overdue: false, usage: { limit: 50 } }) },
  }
  const ping = () => web.fetch(new Request(base + '/unlock', { method: 'HEAD', headers: probe }), healthEnv)
  const healthy = await ping()
  assert.equal(healthy.status, 204)
  const publicPing = (headers) =>
    openSite.fetch(new Request(base + '/api/health', { method: 'HEAD', headers }), healthEnv)
  assert.equal((await publicPing({})).status, 403)
  assert.equal((await publicPing(probe)).status, 204)
  assert(!healthy.headers.has('set-cookie') && healthy.body === null)
  assert.equal((await run('/auth/session', probe)).status, 401)
  healthEnv.MOCK.fetch = () => Response.json({ overdue: true, usage: { limit: 50 } })
  assert.equal((await ping()).status, 503)
  healthEnv.MOCK.fetch = () => new Response(null, { status: 500 })
  assert.equal((await ping()).status, 503)
  console.log('PASS health key isolated, no data returned, backlog and upstream failure alert')
  const peer = await login(password)
  const peerAuth = { ...auth, Cookie: peer.headers.get('set-cookie').split(';')[0] }
  assert(peerAuth.Cookie !== auth.Cookie)
  assert.equal((await run('/', {})).headers.get('location'), '/unlock')
  assert.equal((await run('/assets/test.js', auth)).status, 200)
  const { remaining } = await (await run('/auth/session', auth)).json()
  assert(remaining > 28790000 && remaining <= 28800000)
  const result = await run('/api/mock/status?unrelated=1', auth)
  assert.equal(result.status, 200)
  assert(!result.headers.has('Set-Cookie'))
  const called = await run('/m/' + crypto.randomUUID() + '/orders', auth, 'POST')
  assert.equal(called.headers.get('X-Mock-Sequence'), '1')
  env.MOCK_DISABLED = '1'
  assert.equal((await run('/api/mock', auth, 'POST')).status, 503)
  assert.equal(sent, 2)
  const address = '/api/mock/' + crypto.randomUUID()
  assert.equal((await run(address + '?state=paused', auth, 'PATCH')).status, 200)
  assert.equal((await run(address + '?state=active', auth, 'PATCH')).status, 503)
  assert.equal((await run(address, auth, 'DELETE')).status, 200)
  delete env.MOCK_DISABLED
  const client = { 'X-TestDock-Client': 'site', Origin: base }
  const challenge = { 'Sec-Fetch-Dest': 'iframe' }
  assert.equal((await run('/api/mock/verify', challenge)).status, 401)
  const frame = await run('/api/mock/verify', { ...auth, ...challenge })
  assert.equal(frame.status, 200)
  assert(!(await frame.text()).includes(JSON.parse(env.TURNSTILE).secret))
  assert.equal((await run('/api/mock', auth, 'POST')).status, 403)
  const publicRequest = (path, headers = {}, method = 'GET') =>
    openSite.fetch(new Request(base + path, { method, headers }), env)
  assert.equal((await publicRequest('/auth/session')).status, 404)
  assert.equal(
    (await publicRequest('/auth/login', { Origin: base, 'X-TestDock-Login': password }, 'POST')).status,
    404,
  )
  assert.equal((await publicRequest('/auth/owner/stats', auth)).status, 403)
  assert.equal((await publicRequest('/api/mock/status', client)).status, 200)
  assert.equal((await publicRequest('/api/mock', client, 'POST')).status, 403)
  assert.equal((await publicRequest('/api/mock/verify', challenge)).status, 200)
  const nextCreate = (ip = '192.0.2.1', fields = {}) =>
    authorizeCreate(
      new Request(base + '/api/mock', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': ip, 'X-TestDock-Challenge': secret() },
      }),
      env,
      async () => Response.json({ success: true, hostname: env.SITE_HOST, action: 'mock_create', ...fields }),
    )
  for (const mismatch of [{ success: false }, { hostname: 'other.example.org' }, { action: 'other' }]) {
    assert.equal((await nextCreate(undefined, mismatch)).status, 403)
  }
  const slots = await Promise.all(Array.from({ length: 6 }, () => nextCreate()))
  assert.equal(slots.filter((slot) => slot.status === 429).length, 1)
  await slots.find((slot) => typeof slot === 'function')()
  assert.equal(typeof (await nextCreate()), 'function')
  assert.equal(typeof (await nextCreate('192.0.2.2')), 'function')
  const rows = await db.prepare('SELECT used,source FROM site_creates ORDER BY used').all()
  assert.deepEqual(
    rows.results.map((x) => x.used),
    [1, 5],
  )
  assert(!JSON.stringify(rows.results).includes('192.0.2.'))
  await db.prepare('UPDATE site_creates SET day=day-1').run()
  assert.equal(typeof (await nextCreate()), 'function')
  assert.equal(await db.prepare('SELECT count(*) FROM site_creates').first('count(*)'), 1)
  console.log(
    'PASS restricted and public gates, Turnstile action and host, five concurrent reservations, refund, rollover, emergency controls',
  )
  assert((await run('/auth/logout', auth, 'POST')).headers.get('set-cookie').includes('Max-Age=0'))
  assert.equal((await run('/auth/session', auth)).status, 401)
  assert.equal((await run('/assets/test.js', auth)).status, 401)
  assert.equal((await run('/api/mock/status', auth)).status, 401)
  assert.equal((await run('/auth/session', peerAuth)).status, 200)
  const next = await run('/auth/login', { ...peerAuth, 'X-TestDock-Login': password }, 'POST')
  assert.equal(next.status, 204)
  assert.equal((await run('/auth/session', peerAuth)).status, 401)
  const renewed = { ...auth, Cookie: next.headers.get('set-cookie').split(';')[0] }
  assert.equal((await run('/auth/session', renewed)).status, 200)
  await db.prepare('UPDATE site_sessions SET expires=1').run()
  assert.equal((await run('/auth/session', renewed)).status, 401)
  assert.equal((await run('/', renewed)).headers.get('location'), '/unlock')
  assert.equal((await run('/api/mock/status', renewed)).status, 401)
  assert.equal((await run('/auth/login', { ...auth, 'X-TestDock-Login': secret() }, 'POST')).status, 403)
  await login(password)
  assert.equal(await db.prepare('SELECT count(*) AS total FROM site_sessions').first('total'), 1)
  console.log(
    'PASS independent sessions, revoked and expired cookies, renewal, restricted assets and session cleanup',
  )
} finally {
  await local.close()
}
for (const [used, expected] of [
  [3499, ''],
  [3500, '70%'],
  [4250, '85%'],
  [4750, '95%'],
  [5000, '已用完'],
]) {
  const warning = budgetWarning({ used, limit: 5000 })
  assert(expected ? warning.includes(expected) : !warning)
}
console.log('PASS restricted site auth, origin, service isolation, off switch, budget alerts and logout')
