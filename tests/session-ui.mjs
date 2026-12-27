// Exercise the restricted build without a cloud login. All API responses are local fixtures.
import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const server = await preview({
  configFile: false,
  build: { outDir: 'preview/session-fixture' },
  preview: { host: '127.0.0.1', port: 0 },
})
const base = 'http://127.0.0.1:' + server.httpServer.address().port
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const ctx = await browser.newContext()
  const p = await ctx.newPage()
  let valid = false,
    reads = 0
  await ctx.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== base) return route.abort()
    if (url.pathname === '/auth/session') {
      reads++
      return route.fulfill(valid ? { json: { remaining: 28800000 } } : { status: 401, json: {} })
    }
    return route.continue()
  })
  await p.goto(base + '/#format')
  const modal = p.getByRole('dialog', { name: '请重新验证访问权限' })
  await modal.waitFor()
  await p.keyboard.press('Escape')
  assert(await modal.isVisible())
  valid = true
  await modal.getByRole('button', { name: '已验证，重新检查' }).click()
  await modal.waitFor({ state: 'hidden', timeout: 4000 })
  assert.equal(reads, 2)
  const field = p.locator('section:visible .cm-content').first()
  await field.click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.insertText('{"draft":"kept"}')
  await p.evaluate(() => window.dispatchEvent(new Event('testdock-expired')))
  await modal.waitFor()
  const tab = await ctx.newPage()
  await tab.goto(base + '/unlock.html')
  await tab.evaluate(() => new BroadcastChannel('testdock-session').postMessage('login'))
  await modal.waitFor({ state: 'hidden', timeout: 4000 })
  assert.equal(reads, 3)
  assert((await field.innerText()).includes('kept'))
  console.log('PASS locked tab, manual recheck, login broadcast and draft continuity')
} finally {
  await browser.close()
  await server.close()
}
