// Exercise only local build output. No production route or Cloudflare setting is changed.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { Miniflare } from 'miniflare'
import { preview } from 'vite'
const dir = 'preview/public-site'
const read = (path) => readFile(dir + '/' + path, 'utf8')
const html = await read('index.html')
assert(!html.includes('noindex'))
assert(html.includes('rel="canonical" href="https://tools.example.org/"'))
assert.match(await read('_redirects'), /^\/unlock \/ 302$/m)
assert.match(await read('owner.html'), /noindex/)
assert.match(await read('robots.txt'), /Disallow: \/api\//)
assert(html.includes('og:image') && html.includes('apple-touch-icon'))
assert(!(await read('_headers')).includes('X-Robots-Tag'))
assert(!(await readdir(dir)).some((x) => x.startsWith('unlock')))
const entry = html.match(/src="(\/assets\/[^"]+\.js)"/)[1]
const assets = await readdir(dir + '/assets')
const runtime = new Miniflare({
  host: '127.0.0.1',
  cf: false,
  enableDevRegistry: false,
  telemetry: { enabled: false },
  workers: [
    {
      config: {
        name: 'testdock',
        compatibilityDate: '2025-09-01',
        manifest: {
          mainModule: 'static.mjs',
          modules: {
            'static.mjs': {
              type: 'esm',
              contents: 'export default {fetch(){return new Response(null,{status:500})}}',
            },
          },
        },
        assets: {
          directory: dir,
          hasUserWorker: true,
          notFoundHandling: '404-page',
          runWorkerFirst: ['/api/*', '/m/*', '/auth/*'],
        },
        env: { ASSETS: { type: 'assets' } },
      },
    },
  ],
})
try {
  const get = (path) => runtime.dispatchFetch('http://localhost' + path)
  for (const path of ['/', '/recover.js', '/assets/send-menu-obsolete.js', '/assets/previous.css']) {
    const res = await get(path)
    assert.equal(res.status, path.startsWith('/assets/') ? 404 : 200)
    assert.match(res.headers.get('cache-control'), /no-store/)
    assert.doesNotMatch(res.headers.get('cache-control'), /immutable|max-age/)
  }
  const script = await get(entry)
  assert.equal(script.status, 200)
  assert.match(script.headers.get('cache-control'), /public, max-age=3600, immutable/)
  assert.doesNotMatch(script.headers.get('content-security-policy'), /unsafe-eval/)
  const isolated = await get('/assets/' + assets.find((x) => x.startsWith('isolated-json-compute.')))
  assert.match(isolated.headers.get('content-security-policy'), /unsafe-eval/)
  console.log('PASS static headers on HTML, fingerprinted JS, isolated worker and missing JS/CSS')
} finally {
  await runtime.dispose()
}

// Use real HTTP responses, since Playwright routing would disable the browser cache.
let failure
let documents = 0
const server = await preview({
  configFile: false,
  build: { outDir: dir },
  preview: { host: '127.0.0.1', port: 0 },
  plugins: [
    {
      name: 'release-switch',
      configurePreviewServer(app) {
        app.middlewares.use((req, res, next) => {
          if (req.url === '/') documents++
          if (!failure || req.url !== failure.path || Date.now() >= failure.until) return next()
          res.writeHead(404, { 'Cache-Control': failure.cache })
          res.end()
        })
      },
    },
  ],
})
const base = 'http://127.0.0.1:' + server.httpServer.address().port
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const shared = '/assets/' + assets.find((x) => x.startsWith('send-menu-'))
  const style = html.match(/href="(\/assets\/[^"]+\.css)"/)[1]
  for (const path of [entry, shared, style]) {
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    documents = 0
    failure = { path, until: Date.now() + 1500, cache: 'public, max-age=3600, immutable' }
    await page.goto(base + '/#data', { waitUntil: 'commit' })
    await page.waitForFunction(() => performance.getEntriesByType('navigation')[0].type === 'reload')
    await page.locator('.personname').waitFor()
    assert(
      await page.evaluate(() => document.querySelector('link[rel="stylesheet"]').sheet.cssRules.length > 0),
    )
    assert.equal(documents, 2)
    assert.equal(new URL(page.url()).hash, '#data')
    await page.close()
  }
  console.log('PASS transient cached 404 recovers the entry, shared data dependency and stylesheet')
  const data = '/assets/' + assets.find((x) => x.startsWith('Data-'))
  const stale = await browser.newPage()
  stale.setDefaultTimeout(10000)
  failure = { path: data, until: Infinity, cache: 'no-store' }
  documents = 0
  await stale.goto(base + '/#data', { waitUntil: 'commit' })
  await stale.waitForFunction(() => performance.getEntriesByType('navigation')[0].type === 'reload')
  await stale.getByText('工具加载失败').waitFor()
  assert.equal(documents, 2)
  await stale.close()
  const draft = await browser.newPage()
  draft.setDefaultTimeout(10000)
  await draft.goto(base + '/#format')
  const editor = draft.locator('section:visible .cm-content').first()
  await editor.click()
  await draft.keyboard.press('ControlOrMeta+a')
  await draft.keyboard.insertText('{"draft":"preserved"}')
  const nav = (name) => draft.locator('aside').getByRole('button', { name, exact: true }).click()
  await nav('测试资料生成')
  await draft.getByText('工具加载失败').waitFor()
  failure = null
  const opened = draft.waitForEvent('popup')
  await draft.getByText('在新标签页打开工具').click()
  const fresh = await opened
  await fresh.locator('.personname').waitFor()
  await fresh.close()
  await nav('JSON 格式化')
  assert.match(await editor.innerText(), /preserved/)
  await draft.close()
  console.log('PASS no reload loop, old tab preserves draft and opens new tool separately')
  for (const width of [360, 1280]) {
    const p = await browser.newPage({ viewport: { width, height: 800 } })
    const blocked = []
    await p.addInitScript(() => {
      window.deniedImages = []
      document.addEventListener('securitypolicyviolation', (event) => {
        if (event.effectiveDirective === 'img-src') window.deniedImages.push(event.blockedURI)
      })
    })
    p.setDefaultTimeout(9000)
    await p.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin === base && !/^\/(api|auth|m)\//.test(url.pathname)) return route.continue()
      blocked.push(url.pathname)
      return route.abort()
    })
    await p.goto(base + '/#format')
    const editor = p.locator('section:visible .cm-content').first()
    await editor.click()
    await p.keyboard.press('ControlOrMeta+a')
    await p.keyboard.insertText('{"available":true}')
    const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
    await click('页面帮助')
    const help = p.locator('dialog[open]')
    await help.getByText('隐私与数据保留').waitFor()
    assert.equal(await help.locator('a[href$="/testdock/issues"]').count(), 1)
    assert(!(await help.innerText()).includes('登录有效期'))
    assert(await help.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await p.screenshot({ path: 'preview/help-public-' + width + '.png' })
    await click('关闭')
    assert((await editor.innerText()).includes('available'))
    await p.goto(base + '/#mock')
    await click('模拟调用一次')
    await p.getByText('响应 201', { exact: false }).first().waitFor()
    await p.evaluate(async () => {
      for (const path of ['/icon.svg', '/touch.png']) {
        const img = new Image()
        img.src = path
        await img.decode()
      }
    })
    assert.deepEqual(await p.evaluate(() => window.deniedImages), [])
    assert.deepEqual(blocked, [])
    assert.equal(await p.locator('.site-exit').count(), 0)
    await p.close()
    console.log('PASS public', width, 'local editor, help and Mock with all dynamic endpoints blocked')
  }
} finally {
  await browser.close()
  await server.close()
}
