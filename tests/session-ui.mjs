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
  let owner = false,
    paused = false,
    valid = false,
    reads = 0
  await ctx.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== base) return route.abort()
    if (url.pathname === '/auth/session') {
      reads++
      return route.fulfill(valid ? { json: { owner, remaining: 28800000 } } : { status: 401, json: {} })
    }
    if (url.pathname === '/auth/owner/login' || url.pathname === '/auth/owner/logout') {
      owner = url.pathname.endsWith('/login')
      return route.fulfill({ status: 204 })
    }
    if (url.pathname === '/auth/owner/public') {
      paused = route.request().headers()['x-testdock-public'] === 'paused'
      return route.fulfill({ status: 204 })
    }
    if (url.pathname.startsWith('/auth/owner'))
      return route.fulfill({
        json: {
          owner,
          paused,
          created: 3,
          called: 107,
          used: 112,
          publicUsed: 5000,
          publicCreated: 100,
          active: 2,
          remaining: 604800000,
        },
      })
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
  await p.setViewportSize({ width: 360, height: 720 })
  await p.goto(base + '/#mock')
  const button = (name) => p.getByRole('button', { name, exact: true }).first()
  await button('云端 Mock').click()
  let creates = 0
  await p.route('**/api/mock/verify', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><p>Fixture</p>' }),
  )
  await p.route('**/api/mock', (r) => {
    creates++
    assert.equal(r.request().headers()['x-testdock-challenge'], 'fixture-proof')
    return r.fulfill({ status: 429, json: { error: '同一网络今天已创建 5 个地址' } })
  })
  await button('创建云端地址').click()
  assert(await button('确认创建').isDisabled())
  await button('取消').click()
  assert.equal(creates, 0)
  await button('创建云端地址').click()
  const widget = p.frameLocator('iframe[title="Cloudflare 人机验证"]')
  await widget.locator('p').waitFor()
  const send = (value) =>
    widget
      .locator('p')
      .evaluate((el, value) => parent.postMessage({ kind: 'mock_create', value }, location.origin), value)
  await send('')
  await p.getByText('验证未完成', { exact: false }).waitFor()
  assert(await button('确认创建').isDisabled())
  await send('fixture-proof')
  await button('确认创建').click()
  await p.getByText('同一网络今天已创建', { exact: false }).waitFor()
  assert.equal(creates, 1)
  await button('本地模拟').click()
  assert.equal(await p.locator('iframe').count(), 0)
  console.log('PASS create disabled until verified, cancel, failure, quota and local fallback')
  await tab.setViewportSize({ width: 360, height: 780 })
  await tab.goto(base + '/owner.html')
  const control = (name) => tab.getByRole('button', { name, exact: true })
  await tab.locator('#owner-key').fill('synthetic')
  await control('登录站长模式 →').click()
  await control('暂停公共服务').waitFor()
  assert.equal(await tab.locator('#reads').innerText(), '2')
  assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await tab.screenshot({ path: 'preview/owner-mobile.png', fullPage: true })
  await control('暂停公共服务').click()
  await control('取消').click()
  assert(!paused)
  await control('暂停公共服务').click()
  await control('确认').click()
  await control('恢复公共服务').click()
  await control('确认').click()
  await control('暂停公共服务').waitFor()
  assert(!paused)
  await button('云端 Mock').click()
  await p.getByText('站长专属 · 独立计量').waitFor()
  await button('创建云端地址').click()
  assert.equal(await p.locator('iframe').count(), 0)
  const hours = p.getByRole('spinbutton')
  await hours.fill('169')
  await button('确认创建').click()
  assert.equal(creates, 1)
  await p.route('**/api/mock', (r) => {
    assert.equal(r.request().headers()['x-testdock-mode'], 'owner')
    assert.equal(r.request().postDataJSON().hours, 48)
    return r.fulfill({
      status: 201,
      json: {
        id: crypto.randomUUID(),
        owner: true,
        logs: [],
        expires: Date.now() + 172800000,
        usage: { used: 1, created: 1, called: 0, owner: true, limit: null, reset: Date.now() + 3600000 },
      },
    })
  })
  await hours.fill('48')
  await button('确认创建').click()
  await p.getByText('站长地址 · 已调用 0 次').waitFor()
  await control('退出站长模式').click()
  await p.getByText('未创建地址').waitFor()
  assert.equal(await p.locator('.owner-nav').count(), 0)
  console.log(
    'PASS mobile console, pause confirmation, cross-tab role and creation after public budget exhausted',
  )
  console.log('PASS locked tab, manual recheck, login broadcast and draft continuity')
} finally {
  await browser.close()
  await server.close()
}
