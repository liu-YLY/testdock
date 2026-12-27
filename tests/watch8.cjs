module.exports = async ({ p, nav, click, select, see, shot, assert, log, m }) => {
  const calls = []
  const isRead = (r) => r.method() === 'GET' && r.url().includes('?after=')
  p.on('request', (r) => {
    if (isRead(r)) calls.push(new URL(r.url()).searchParams.get('after'))
  })
  await p.clock.install()
  await p.reload()
  await nav('接口模拟')
  await click('云端 Mock')
  await click('创建云端地址')
  await click('确认创建')
  await see('剩余 100 次')
  await select('监听时长', '5')
  await see('最多 20 次')
  await select('监听时长', '3')
  await see('最多 12 次')
  await select('监听时长', '1')
  await p.clock.runFor(30000)
  assert.equal(calls.length, 0)
  const copy = async (n) => {
    await click(n)
    return p.evaluate(() => window.copied)
  }
  const url = await copy('复制地址'),
    key = await copy('复制调用密钥'),
    code = await copy('复制恢复码')
  const external = () => p.request.post(url, { headers: { Authorization: 'Bearer ' + key } })
  const done = async () => p.waitForFunction(() => !document.querySelector('.mock-log-title button').disabled)
  const untilRead = async (action) => {
    const response = p.waitForResponse((res) => isRead(res.request()))
    await action()
    await (await response).finished()
    await done()
  }
  const start = () => untilRead(() => click('开始监听'))
  const advance = () => untilRead(() => p.clock.runFor(16000))
  await start()
  await see('正在监听')
  assert.deepEqual(calls, ['0'])
  assert.equal((await external()).status(), 503)
  await advance()
  await see('剩余 99 次')
  await see('SERVICE_BUSY')
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.evaluate(() => window.scrollTo(0, 0))
  await shot('watch', true)
  if (!m) {
    const siblings = []
    try {
      for (let i = 0; i < 2; i++) {
        const tab = await p.context().newPage()
        siblings.push(tab)
        tab.setDefaultTimeout(5000)
        tab.on('request', (r) => {
          if (isRead(r)) calls.push('duplicate')
        })
        const hit = (name) => tab.getByRole('button', { name, exact: true }).click()
        await tab.goto(p.url())
        await hit('云端 Mock')
        await hit('恢复地址')
        await tab.locator('input[aria-label=恢复码]').fill(code)
        await hit('确认恢复')
        await hit('开始监听')
        await tab.getByText(/另一个标签页正在监听/).waitFor()
      }
      assert(!calls.includes('duplicate'))
      log('three tabs, one Web Lock owner')
    } finally {
      await Promise.all(siblings.map((t) => t.close()))
    }
  }
  await nav('JSON 格式化')
  const before = calls.length
  await p.clock.runFor(31000)
  await nav('接口模拟')
  await see('已暂停监听')
  assert.equal(calls.length, before)
  assert.equal((await external()).status(), 503)
  await click('恢复监听')
  await see('正在监听')
  await advance()
  await see('QUEUE_FULL')
  assert.equal(calls.at(-1), '1')
  await click('暂停监听')
  await click('停止监听')
  await click('暂停调用')
  await click('确认暂停')
  await see('已暂停调用')
  assert.equal((await external()).status(), 423)
  await click('恢复调用')
  await see('剩余 98 次')
  assert.equal((await external()).status(), 201)
  await click('刷新记录')
  await see('ORD-1042')
  log('idle, incremental sequence, pause, resume, independent service controls')
  if (!m) {
    const base = calls.length
    await start()
    for (let i = 0; i < 3; i++) await advance()
    await p.clock.runFor(16000)
    await see('监听已结束')
    assert.equal(calls.length - base, 4)
    await start()
    const beforeSleep = calls.length
    await p.clock.fastForward(90000)
    await see('已暂停监听')
    assert.equal(calls.length, beforeSleep)
    await click('停止监听')
    await start()
    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await p.clock.runFor(31000)
    await p.evaluate(() => {
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await see('已暂停监听')
    assert.equal(calls.length, beforeSleep + 1)
    await click('停止监听')
    log('one minute cap, no backfill after sleep, background pause')
    const pattern = '**/api/mock/*?after=*'
    // Hold the response until the page cancels the request. Never forward an already aborted route.
    const failed = p.waitForEvent('requestfailed', isRead)
    await p.route(pattern, () => {})
    const receipt = p.waitForRequest(isRead)
    const initial = calls.length
    await click('开始监听')
    await receipt
    await p.clock.runFor(8000)
    assert(await p.getByRole('button', { name: '刷新记录', exact: true }).isDisabled())
    await click('停止监听')
    await failed
    await p.unroute(pattern)
    await p.clock.runFor(16000)
    assert.equal(calls.length, initial + 1)
    log('in-flight refresh blocks manual overlap, stop cancels pending work')
    for (const status of [403, 429]) {
      await p.route(pattern, (r) => r.fulfill({ status, json: { error: '测试拒绝' } }))
      const mark = calls.length
      await click('开始监听')
      await see('监听已停止')
      await p.clock.runFor(30000)
      assert.equal(calls.length, mark + 1)
      await p.unroute(pattern)
    }
    await p.route(pattern, (r) => r.abort())
    const mark = calls.length
    await click('开始监听')
    await see('查询失败 1/3')
    await p.clock.runFor(16000)
    await see('查询失败 2/3')
    await p.clock.runFor(16000)
    await see('连续 3 次')
    assert.equal(calls.length, mark + 3)
    await p.unroute(pattern)
    log('403/429 immediate stop, three network failures stop')
  }
  await click('停用')
  await click('确认停用')
  await see('未创建地址')
}
