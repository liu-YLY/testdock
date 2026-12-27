module.exports = async ({ p, nav, btn, q, click, see, read, fill, shot, wait, assert, m, log }) => {
  await nav('JSON 格式化')
  await click('收藏JSON 格式化')
  const v = '{"tag":"draft-96735"}'
  await fill('原始 JSON', v)
  await click('格式化')
  await see('去校验')
  await nav('工具总览')
  await nav('JSON 格式化')
  if (m) await click('原文')
  assert.equal(await read('原始 JSON'), v)
  const check = async () =>
    assert.equal(
      await p.evaluate(() =>
        JSON.stringify([location.href, localStorage, sessionStorage]).includes('draft-96735'),
      ),
      false,
    )
  await check()
  await p.reload()
  assert.notEqual(await read('原始 JSON'), v)
  assert.equal(await btn('取消收藏JSON 格式化').getAttribute('aria-pressed'), 'true')
  await check()
  await fill('原始 JSON', '{"order":1,"order":2}')
  await click('格式化')
  await see('重复')
  if (m) await click('原文')
  await fill('原始 JSON', '{"order":9007199254740993}')
  await click('格式化')
  await see('整数')
  await shot('blocked-number')
  log('refresh, storage, duplicate keys, large integer')
}
