const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const { preview } = await import('vite')
  process.env.TESTDOCK_MOCK_BUDGET = '3'
  const server = await preview({ mode: 'test', preview: { host: '127.0.0.1', port: 0 } })
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const p = await b.newPage({ colorScheme: 'dark', viewport: { width: 1024, height: 900 } })
    p.setDefaultTimeout(8000)
    const button = (name) => p.getByRole('button', { name, exact: true }).first()
    const click = (name) => button(name).click()
    const see = (text) => p.getByText(text, { exact: false }).first().waitFor()
    const requests = []
    p.on('request', (r) => {
      if (r.url().startsWith(url + 'api/') || r.url().startsWith(url + 'm/')) requests.push(r.method())
    })
    const wrong = await p.request.post(url + 'api/mock', {
      headers: { Origin: 'https://example.invalid' },
      data: {},
    })
    assert.equal(wrong.status(), 403)
    const noKey = await p.request.get(url + 'api/mock/invalid')
    assert.equal(noKey.status(), 403)
    await p.goto(url + '#mock')
    await click('云端 Mock')
    assert.deepEqual(requests, [])
    await click('创建云端地址')
    await click('确认创建')
    await see('剩余 100 次')
    await click('调用一次')
    await see('今日预算已用完')
    assert.deepEqual(requests, ['POST', 'POST', 'GET'])
    assert.equal(await button('开始监听').count(), 0)
    assert(await button('刷新记录').isDisabled())
    await see('SERVICE_BUSY')
    await p.evaluate(() => window.scrollTo(0, 0))
    await p.screenshot({ path: 'preview/budget-dark.png', fullPage: true })
    await click('停用')
    await click('确认停用')
    await see('未创建地址')
    assert.deepEqual(requests, ['POST', 'POST', 'GET', 'DELETE'])
    process.env.TESTDOCK_MOCK = 'off'
    await p.reload()
    await click('云端 Mock')
    await click('创建云端地址')
    await click('确认创建')
    await see('HTTP Mock 已关闭')
    await click('本地模拟')
    await click('模拟调用一次')
    await see('ORD-1042')
    await p.goto(url + '#data')
    await see('Danial Heller')
    await click('校验本条')
    await see('校验通过')
    assert.deepEqual(requests, ['POST', 'POST', 'GET', 'DELETE', 'POST'])
    console.log(
      'PASS same-origin gate, real 3-request budget, revoke while exhausted, off switch and static fallback',
    )
  } finally {
    await b.close()
    await server.close()
  }
})()
