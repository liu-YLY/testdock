import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({ mode: 'test', preview: { host: '127.0.0.1', port: 0 } })
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const base = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
  for (const minutes of [3, 5]) {
    const p = await b.newPage({ viewport: { width: 320, height: 830 }, colorScheme: 'dark' })
    const req = []
    p.on('request', (r) => {
      if (r.url().startsWith(base + 'api/')) req.push(r.method())
    })
    p.setDefaultTimeout(4200)
    await p.clock.install()
    await p.goto(base + '#mock')
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    await click('云端 Mock')
    await click('创建云端地址')
    await click('确认创建')
    await p.getByText('剩余 100 次').waitFor()
    await p.clock.fastForward(1800000)
    assert.deepEqual(req, ['POST'])
    await p.getByRole('combobox', { name: '监听时长' }).selectOption(String(minutes))
    await click('开始监听')
    await p.getByText('正在监听').waitFor()
    const tick = async (ms) => {
      await p.clock.runFor(ms)
      await p.waitForFunction(() => !document.querySelector('.mock-log-title button').disabled)
    }
    await tick(1000)
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    for (let i = 0; i < minutes * 4; i++) {
      await tick(15000)
      await p.waitForTimeout(70)
    }
    await p.getByText('监听已结束').waitFor()
    const count = req.filter((r) => r === 'GET').length
    console.log(minutes, 'minutes, reads', count, 'idle 30 minutes zero reads, 320px dark layout fits')
    assert.equal(count, minutes * 4)
    await click('停用')
    await click('确认停用')
    await p.getByText('未创建地址').waitFor()
    await p.close()
  }
} finally {
  await b.close()
  await server.close()
}
