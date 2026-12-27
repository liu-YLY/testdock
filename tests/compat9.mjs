// Local browser test page for an installed browser, including Safari with
// WebDriver disabled. Only the test server registers these two routes.
import { preview } from 'vite'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const name = process.argv[2]
assert(['safari', 'chrome', 'msedge'].includes(name), 'Choose safari, chrome or msedge')
const html = await readFile(new URL('compat9.html', import.meta.url), 'utf8')
let complete
const received = new Promise((resolve) => {
  complete = resolve
})
const server = await preview({
  mode: 'test',
  preview: { host: '127.0.0.1', port: 0 },
  plugins: [
    {
      name: 'testdock-compat',
      configurePreviewServer(app) {
        app.middlewares.use(async (req, res, next) => {
          if (req.url === '/check') {
            res
              .writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Cache-Control': 'no-store' })
              .end(html)
            return
          }
          if (req.url !== '/result' || req.method !== 'POST') return next()
          if (
            req.headers.origin !== 'http://' + req.headers.host ||
            Number(req.headers['content-length']) > 4000
          )
            return res.writeHead(403).end()
          let raw = ''
          for await (const block of req) raw += block
          res.writeHead(204).end()
          complete(JSON.parse(raw))
        })
      },
    },
  ],
})
let browser, timer
try {
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/check'
  if (name === 'safari') {
    assert.equal(process.platform, 'darwin')
    await promisify(execFile)('open', ['-g', '-a', 'Safari', url])
  } else {
    browser = await chromium.launch({ channel: name })
    const page = await browser.newPage({ viewport: { width: 1420, height: 920 } })
    const response = await page.goto(url)
    console.log('started', name, response.status(), await page.title())
  }
  const report = await Promise.race([
    received,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Browser did not report within 180s')), 180000)
    }),
  ])
  console.log(name, browser?.version() || report.version, JSON.stringify(report))
  assert.equal(report.ok, true)
  assert.deepEqual(report.widths, [1280, 360])
  assert.equal(report.opened, 80)
} finally {
  clearTimeout(timer)
  await browser?.close()
  await server.close()
}
