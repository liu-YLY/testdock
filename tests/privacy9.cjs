module.exports = async ({ p, q, nav, click, see, assert, log, shot }) => {
  const marker = 'synthetic-note-9061'
  const leaks = new Set()
  p.on('console', (m) => {
    if (m.text().includes(marker)) leaks.add('console')
  })
  p.on('request', (r) => {
    if (r.url().includes(marker) || r.postData()?.includes(marker)) leaks.add('network')
  })
  await nav('工具总览')
  await q('[data-open=markdown]:visible').click()
  const pane = q('main>section:visible')
  const input = pane.locator('textarea')
  await input.fill(['```mermaid', marker, '```'].join('\n'))
  await see('图表语法有误')
  await shot('invalid-diagram')
  if (
    await p.evaluate(
      (k) => JSON.stringify([location.href, history.state, localStorage, sessionStorage]).includes(k),
      marker,
    )
  )
    leaks.add('storage or URL')
  assert.deepEqual([...leaks], [], 'invalid diagram must stay in the editor')
  await input.fill(['```mermaid', 'graph TD', 'A[One] --> B[Two]', '```'].join('\n'))
  await pane.locator('.mermaid svg').waitFor()
  await click('清空')
  assert.equal(await q('body > div[id^=dmermaid]').count(), 0)
  log('diagram error privacy, correction and cleanup')
}
