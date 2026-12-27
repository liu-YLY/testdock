const baseURL = process.env.TEST_URL || 'http://127.0.0.1:4517/'
module.exports = async ({ p, q, assert, click, nav, see, fill, read, m, log }) => {
  const { loadEnv } = await import('vite')
  const value = loadEnv('production', process.cwd(), 'VITE_WEBHOOK_URL').VITE_WEBHOOK_URL
  const target = URL.parse(value)
  const enabled = !!(
    target &&
    ['https:', 'http:'].includes(target.protocol) &&
    !target.username &&
    !target.password
  )
  const intercepted = []
  await p.context().route(/^https?:/, async (route) => {
    if (route.request().url().startsWith(baseURL)) return route.continue()
    intercepted.push(route.request().url())
    await route.abort()
  })
  await p.goto(baseURL + '#hook')
  await p.reload()
  await see('快捷操作')
  assert.equal(await q('main h1').first().innerText(), '工具总览')
  await nav('JSON 格式化')
  await fill('原始 JSON', '{"draft":7}')
  await p.keyboard.press('Control+k')
  await p.getByRole('searchbox').fill('webhook')
  const result = q('dialog .webhook-link')
  if (enabled) {
    await result.waitFor()
    assert.equal(await result.getAttribute('href'), target.href)
  } else {
    await q('dialog').getByText('没有找到相关工具').waitFor()
    assert.equal(await result.count(), 0)
  }
  await q('dialog[open]').getByRole('button', { name: '关闭', exact: true }).click()
  if (m) await click('工具导航')
  const link = q('aside .webhook-link')
  assert.equal(await q('aside').getByText('外部工具', { exact: true }).count(), Number(enabled))
  assert.equal(await link.count(), Number(enabled))
  assert.equal(intercepted.length, 0)
  if (enabled) {
    assert.equal(await link.getAttribute('href'), target.href)
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
    const [popup] = await Promise.all([p.context().waitForEvent('page'), link.click()])
    await popup.close()
    const sent = new URL(target)
    sent.hash = ''
    assert.deepEqual(intercepted, [sent.href])
  } else if (m) await click('关闭导航')
  assert.equal(await read('原始 JSON'), '{"draft":7}')
  await click('页面帮助')
  await q('dialog[open]').waitFor()
  assert.equal(await q('dialog').getByText('Webhook 调试').count(), Number(enabled))
  log(
    enabled ? 'configured link intercepted, draft retained' : 'no external entry in navigation, search or help',
  )
}
