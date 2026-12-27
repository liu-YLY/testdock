// The host-specific WAF filters traffic before the Worker. A routing marker is not a session.
import { authorizeCreate, challengeFrame } from './create.mjs'
const cookieName = '__Host-td3'
const lifetime = 8 * 3600
const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
}
const error = (status, error) => Response.json({ error }, { status, headers })
const deny = () => error(403, '请重新验证访问口令。')
const session = (value, seconds) =>
  new Response(null, {
    status: 204,
    headers: {
      ...headers,
      'Set-Cookie':
        cookieName + '=' + value + '; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + seconds,
    },
  })

async function digest(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

const loginPage = () => new Response(null, { status: 302, headers: { ...headers, Location: '/unlock' } })

async function signIn(env, previous) {
  const token = env.SESSION_PREFIX + '.' + crypto.randomUUID() + crypto.randomUUID()
  const now = Date.now()
  const db = env.SESSIONS
  // Reauthentication replaces this browser's session without affecting other devices.
  await db.batch([
    db.prepare('DELETE FROM site_sessions WHERE expires<=?').bind(now),
    db.prepare('DELETE FROM site_sessions WHERE digest=?').bind(previous),
    db
      .prepare('INSERT INTO site_sessions (digest,expires) VALUES (?,?)')
      .bind(await digest(token), now + lifetime * 1000),
  ])
  return session(token, lifetime)
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (url.protocol !== 'https:' || url.host !== env.SITE_HOST || !env.SESSION_PREFIX) return deny()
    const path = url.pathname
    const { method } = req
    const read = method === 'GET' || method === 'HEAD'
    const origin = req.headers.get('Origin')
    if (origin ? origin !== url.origin : !read) return deny()
    if (method === 'HEAD' && path === '/unlock' && req.headers.has('X-TestDock-Probe'))
      return health(req, env, true)
    if (read && ['/unlock', '/unlock.css', '/unlock.js'].includes(path)) return env.ASSETS.fetch(req)
    const field = req.headers
      .get('Cookie')
      ?.split(/;\s*/)
      .find((c) => c.startsWith(cookieName + '='))
    const token = field?.slice(cookieName.length + 1)
    const hash = token?.startsWith(env.SESSION_PREFIX + '.') ? await digest(token) : ''
    const landing = read && (path === '/' || path === '/index.html')
    try {
      if (path === '/auth/login' && method === 'POST') {
        const key = req.headers.get('X-TestDock-Login')
        if (!key || key.length !== 32 || (await digest(key)) !== env.LOGIN_SHA256) return deny()
        const allowed = await env.SIGNIN_LIMIT.limit({ key: 'login' })
        if (!allowed.success) return error(429, '验证过于频繁，请稍后重试。')
        return await signIn(env, hash)
      }
      if (path === '/auth/logout' && method === 'POST') {
        if (hash) await env.SESSIONS.prepare('DELETE FROM site_sessions WHERE digest=?').bind(hash).run()
        return session('', 0)
      }
      const row =
        hash &&
        (await env.SESSIONS.prepare('SELECT expires FROM site_sessions WHERE digest=? AND expires>?')
          .bind(hash, Date.now())
          .first())
      if (!row) return landing ? loginPage() : error(401, '会话已失效，请重新验证。')
      if (path === '/auth/session' && method === 'GET')
        return Response.json({ remaining: Math.max(0, row.expires - Date.now()) }, { headers })
    } catch {
      return error(503, '会话服务暂不可用，请稍后重试。')
    }
    if (
      read &&
      (landing ||
        path.startsWith('/assets/') ||
        ['/dependencies.txt', '/icon.svg', '/touch.png', '/share.png', '/404'].includes(path))
    )
      return env.ASSETS.fetch(req)

    if (
      read &&
      req.headers.get('Sec-Fetch-Dest') === 'document' &&
      !path.startsWith('/api/') &&
      !path.startsWith('/m/')
    ) {
      const missing = await env.ASSETS.fetch(new URL('/404', url))
      return new Response(missing.body, { status: 404, headers: missing.headers })
    }
    return bridge(req, env, url)
  },
}

// The probe never returns a session, the response payload, usage or identifiers.
export async function health(req, env, restricted) {
  const key = req.headers.get('X-TestDock-Probe')
  const reply = (status) => new Response(null, { status, headers })
  if (!key || key.length !== 64 || (await digest(key)) !== env.PROBE_SHA256) return reply(403)
  try {
    const [index, status] = await Promise.all([
      env.ASSETS.fetch(new Request(new URL('/', req.url))),
      env.MOCK.fetch('https://' + env.MOCK_HOST + '/api/mock/status', {
        headers: { 'X-TestDock-Admin': env.MOCK_ADMIN },
      }),
    ])
    if (!index.ok || !(await index.text()).includes('id="root"') || !status.ok || env.MOCK_DISABLED === '1')
      return reply(503)
    if (restricted) await env.SESSIONS.prepare('SELECT 1 FROM site_sessions LIMIT 1').first()
    await env.SESSIONS.prepare('SELECT 1 FROM site_creates LIMIT 1').first()
    const data = await status.json()
    return reply(data.overdue === false && data.usage?.limit > 0 ? 204 : 503)
  } catch {
    return reply(503)
  }
}

export async function bridge(req, env, url) {
  const { pathname: path } = url
  const { method } = req
  const challenge = path === '/api/mock/verify' && method === 'GET'
  const create = path === '/api/mock' && method === 'POST'
  const info = path === '/api/mock/status' && method === 'GET'
  const manage = /^\/api\/mock\/[a-f0-9-]{36}$/.test(path) && ['GET', 'PATCH', 'DELETE'].includes(method)
  const call = /^\/m\/[a-f0-9-]{36}\/[a-zA-Z0-9_/-]{1,255}$/.test(path) && ['GET', 'POST'].includes(method)
  if (!challenge && !create && !info && !manage && !call) return error(404, '页面不存在')
  if (
    challenge ? req.headers.get('Sec-Fetch-Dest') !== 'iframe' : req.headers.get('X-TestDock-Client') !== 'site'
  )
    return deny()
  if (
    env.MOCK_DISABLED === '1' &&
    !(manage && (method === 'DELETE' || (method === 'PATCH' && url.searchParams.get('state') === 'paused')))
  )
    return error(503, '云端 Mock 已暂停，本地模拟仍可用。')
  const forward = new Headers()
  for (const name of ['Authorization', 'Content-Type', 'X-Mock-Caller']) {
    if (req.headers.has(name)) forward.set(name, req.headers.get(name))
  }
  if (!call) forward.set('X-TestDock-Admin', env.MOCK_ADMIN)
  const target = new URL('https://' + env.MOCK_HOST)
  target.pathname = path
  for (const name of ['after', 'state']) {
    if (manage && url.searchParams.has(name)) target.searchParams.set(name, url.searchParams.get(name))
  }
  try {
    if (challenge) return challengeFrame(env)
    const release = create && (await authorizeCreate(req, env))
    if (release instanceof Response) return release
    const result = await env.MOCK.fetch(target.href, {
      method,
      headers: forward,
      body: create ? req.body : null,
      redirect: 'manual',
    })
    if (release && !result.ok) await release()
    if (!result.headers.get('Content-Type')?.includes('application/json'))
      return error(503, '云端暂不可用，可切回本地模拟。')
    const output = new Headers(headers)
    for (const name of ['Content-Type', 'X-Mock-Sequence', 'Retry-After']) {
      if (result.headers.has(name)) output.set(name, result.headers.get(name))
    }
    return new Response(result.body, { status: result.status, headers: output })
  } catch {
    return error(503, '云端连接中断，请先刷新记录确认调用结果。')
  }
}
