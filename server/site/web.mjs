// Static assets are protected by the site-specific edge rule before asset routing.
// Only the sign-in page and its stylesheet/script are anonymous.
const cookieName = '__Host-testdock'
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

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (url.protocol !== 'https:' || url.host !== env.SITE_HOST || !env.SESSION_KEY) return deny()
    const path = url.pathname
    const { method } = req
    const origin = req.headers.get('Origin')
    if (origin ? origin !== url.origin : method !== 'GET') return deny()
    if (path === '/auth/login' && method === 'POST') {
      const key = req.headers.get('X-TestDock-Login')
      if (!key || key.length !== 32 || (await digest(key)) !== env.LOGIN_SHA256) return deny()
      return session(env.SESSION_KEY, 8 * 3600)
    }
    const cookies = req.headers.get('Cookie')?.split(/;\s*/) ?? []
    if (!cookies.includes(cookieName + '=' + env.SESSION_KEY)) return deny()
    if (path === '/auth/logout' && method === 'POST') return session('', 0)

    const create = path === '/api/mock' && method === 'POST'
    const info = path === '/api/mock/status' && method === 'GET'
    const manage = /^\/api\/mock\/[a-f0-9-]{36}$/.test(path) && ['GET', 'PATCH', 'DELETE'].includes(method)
    const call = /^\/m\/[a-f0-9-]{36}\/[a-zA-Z0-9_/-]{1,255}$/.test(path) && ['GET', 'POST'].includes(method)
    if (!create && !info && !manage && !call) return error(404, '页面不存在')
    if (req.headers.get('X-TestDock-Client') !== 'site') return deny()
    if (env.MOCK_DISABLED === '1') return error(503, '云端 Mock 已暂停，本地模拟仍可用。')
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
      const result = await env.MOCK.fetch(target.href, {
        method,
        headers: forward,
        body: create ? req.body : null,
        redirect: 'manual',
      })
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
  },
}
