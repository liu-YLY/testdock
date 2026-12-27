module.exports = async ({ p, nav, click, see, q, assert, log }) => {
  await nav('接口模拟')
  await click('云端 Mock')
  await click('创建云端地址')
  await click('确认创建')
  await see('剩余 100 次')
  await click('调用一次')
  await see('SERVICE_BUSY')
  await click('调用一次')
  await see('QUEUE_FULL')
  let release
  const pending = new Promise((resolve) => {
    release = resolve
  })
  await p.route(
    '**/api/mock/*?after=2',
    async (route) => {
      await pending
      await route.continue()
    },
    { times: 1 },
  )
  const received = p.waitForRequest((r) => r.url().includes('?after=2'))
  await click('开始监听')
  await received
  await q('.logs button').last().click()
  await see('SERVICE_BUSY')
  release()
  await p.waitForFunction(() => !document.querySelector('.mock-log-title button').disabled)
  assert.match(await q('.logs .chosen').innerText(), /第 1 次/, 'refresh replaced the selected record')
  await click('停止监听')
  await click('停用')
  await click('确认停用')
  await see('未创建地址')
  log('keep history selection while a delayed response arrives')
}
