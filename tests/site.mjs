import { readFile } from 'node:fs/promises'
import { startMock } from '../server/local.mjs'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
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
  const env = {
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
