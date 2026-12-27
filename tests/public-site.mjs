// Exercise only local build output. No production route or Cloudflare setting is changed.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { chromium } from 'playwright'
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
const server = await preview({
  configFile: false,
  build: { outDir: dir },
  preview: { host: '127.0.0.1', port: 0 },
})
const base = 'http://127.0.0.1:' + server.httpServer.address().port
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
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
