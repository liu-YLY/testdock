import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import web from '../server/site/web.mjs'
import { budgetWarning } from '../src/serviceUsage.js'

const secret = () => randomBytes(16).toString('hex')
const password = secret()
let sent = 0
const env = {
  SITE_HOST: 'site.example.org',
  MOCK_HOST: 'mock.example.org',
  SESSION_KEY: secret(),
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
        init.headers.get('X-TestDock-Admin') === (target.pathname.startsWith('/api/') ? env.MOCK_ADMIN : null),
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
for (const headers of [
  { ...auth, Cookie: '' },
  { ...auth, Origin: 'https://other.example.org' },
  { ...auth, 'X-TestDock-Client': '' },
]) {
  assert.equal((await run('/api/mock', headers, 'POST')).status, 403)
}
assert.equal(sent, 0)
const result = await run('/api/mock/status?unrelated=1', auth)
assert.equal(result.status, 200)
assert(!result.headers.has('Set-Cookie'))
const called = await run('/m/' + crypto.randomUUID() + '/orders', auth, 'POST')
assert.equal(called.headers.get('X-Mock-Sequence'), '1')
env.MOCK_DISABLED = '1'
assert.equal((await run('/api/mock', auth, 'POST')).status, 503)
assert.equal(sent, 2)
assert((await run('/auth/logout', auth, 'POST')).headers.get('set-cookie').includes('Max-Age=0'))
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
