// Optional same-origin bridge. Serving the static tools never needs a running Worker.
export function attachMock(server) {
  let instance
  server.httpServer.once('close', () =>
    instance?.then(
      (m) => m.close(),
      () => {},
    ),
  )
  server.middlewares.use(async (req, res, next) => {
    if (!/^\/(api\/mock(?:[/?]|$)|m\/)/.test(req.url)) return next()
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host)) {
      res.writeHead(403).end()
      return
    }
    const reject = (status, error) => {
      req.resume()
      res
        .writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        .end(JSON.stringify({ error }))
    }
    if (
      req.socket.remoteAddress !== '127.0.0.1' ||
      (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
    )
      return reject(403, '仅允许本机同源访问')
    if (process.env.TESTDOCK_MOCK === 'off') return reject(503, 'HTTP Mock 已关闭，本地模拟仍可用')
    const creating = req.method === 'POST' && req.url.split('?')[0] === '/api/mock'
    if (!creating && !/^Bearer [a-f0-9]{64}$/.test(req.headers.authorization))
      return reject(403, '请使用有效的密钥')
    if (creating && req.headers['content-type']?.split(';')[0] !== 'application/json')
      return reject(415, '请提交 JSON')
    try {
      const headers = {}
      for (const h of ['content-type', 'authorization', 'origin', 'x-mock-caller'])
        if (req.headers[h]) headers[h] = req.headers[h]
      const init = { method: req.method, headers }
      if (creating) {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > 420000) {
            res
              .writeHead(413, { 'Content-Type': 'application/json' })
              .end(JSON.stringify({ error: '配置过大' }))
            return
          }
          chunks.push(chunk)
        }
        init.body = Buffer.concat(chunks)
      } else req.resume()
      instance ??= import('./local.mjs').then(({ startMock }) => startMock(server.config.mode !== 'test'))
      const { runtime } = await instance
      const response = await runtime.dispatchFetch('http://' + req.headers.host + req.url, init)
      const bytes = Buffer.from(await response.arrayBuffer())
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(bytes)
    } catch {
      server.config.logger.error('Mock service unavailable')
      res
        .writeHead(503, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ error: '本机 Mock 服务不可用' }))
    }
  })
}
