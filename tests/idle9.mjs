import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

const server = await preview({ mode: 'test', preview: { port: 0, host: '127.0.0.1' } })
const origin = 'http://127.0.0.1:' + server.httpServer.address().port
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const p = await browser.newPage()
  const requests = []
  const errors = []
  p.on('pageerror', (e) => errors.push(e.name))
  p.on('request', (r) => {
    const url = new URL(r.url())
    if (url.origin === origin && /^\/(api|m)\//.test(url.pathname)) requests.push(r.method())
    else if (/^https?:$/.test(url.protocol) && url.origin !== origin) errors.push('unexpected origin')
  })
  await p.goto(origin + '/#mock')
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await click('云端 Mock')
  assert.deepEqual(requests, [])
  await click('创建云端地址')
  await click('确认创建')
  const read = p.waitForResponse((r) => r.url().includes('?after=0') && r.status() === 200)
  await click('开始监听')
  await (await read).finished()
  await p.waitForFunction(() => !document.querySelector('.mock-log-title button').disabled)
  await click('停止监听')
  await p.getByRole('button', { name: '开始监听', exact: true }).waitFor()
  assert.deepEqual(requests, ['POST', 'GET'])
  const start = Date.now()
  console.log(
    'STOP',
    new Date(start).toISOString(),
    'initial requests',
    requests.length,
    'browser',
    browser.version(),
  )
  for (let min = 5; min <= 30; min += 5) {
    await wait(start + min * 60000 - Date.now())
    assert(await p.getByRole('button', { name: '开始监听', exact: true }).isVisible())
    console.log(
      'idle seconds',
      Math.floor((Date.now() - start) / 1000),
      'additional requests',
      requests.length - 2,
    )
    assert.equal(requests.length, 2)
    assert.deepEqual(errors, [])
  }
  await click('刷新记录')
  await p.waitForFunction(() => !document.querySelector('.mock-log-title button').disabled)
  assert.deepEqual(requests, ['POST', 'GET', 'GET'])
  await click('停用')
  await click('确认停用')
  await p.getByText('未创建地址').waitFor()
  console.log('PASS idle 30 real minutes and working manual refresh', new Date().toISOString())
} finally {
  await browser.close()
  await server.close()
}
