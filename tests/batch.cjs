module.exports = async ({
  width,
  p,
  nav,
  q,
  log,
  wait,
  shot,
  assert,
  click,
  see,
  role,
  btn,
  read,
  select,
  fill,
  m,
  inside,
}) => {
  await select('国家或地区', 'JP')
  await select('资料模板', 'order-customer')
  await q('.config input').fill('30')
  await see('尚未重新生成')
  assert.match(await q('.batch').innerText(), /美国.*6 条/)
  const get = async (name) => {
    await q('summary:visible').filter({ hasText: '导出' }).click()
    let [d] = await Promise.all([p.waitForEvent('download'), click(name)])
    return require('fs').readFileSync(await d.path(), 'utf8')
  }
  assert.equal(JSON.parse(await get('本批 JSON · 6 条')).length, 6)
  await click('生成资料')
  await see('订单金额')
  assert.match(await q('.batch').innerText(), /日本.*30 条/)
  let data = JSON.parse(await get('本批 JSON · 30 条'))
  assert.equal(data.length, 30)
  assert.equal((await get('本批 CSV')).trim().split('\n').length, 31)
  await click('下一页')
  await see(data[25].orderId)
  assert.match(await q('.person.chosen').innerText(), new RegExp(data[25].customer.name))
  await shot('page2', true)
  await q('.person').last().click()
  await see(data[29].orderId)
  assert(await btn('下一条').isDisabled())
  await click('选两条对比')
  await role('checkbox', '选择第 30 条').check()
  await role('checkbox', '选择第 26 条').check()
  await click('对比所选 2 / 2')
  await see('处差异')
  assert.deepEqual(
    [JSON.parse(await read('基准 JSON')).orderId, JSON.parse(await read('对照 JSON')).orderId],
    [data[25].orderId, data[29].orderId],
  )
  await shot('pair-default', true)
  await click('返回测试资料生成')
  await click('交换方向')
  await click('对比所选 2 / 2')
  await click('替换并打开')
  await q('.origin:visible')
    .filter({ hasText: /#30.*#26/ })
    .waitFor()
  await see('处差异')
  assert.deepEqual(
    [JSON.parse(await read('基准 JSON')).orderId, JSON.parse(await read('对照 JSON')).orderId],
    [data[29].orderId, data[25].orderId],
  )
  await shot('pair-rev', true)
  await click('返回测试资料生成')
  await click('结束选择')
  let find = role('searchbox', '搜索姓名、城市或邮编')
  await find.fill('NEVER-FOUND')
  await see('没有匹配的资料')
  assert.equal(await btn('校验本条').count(), 0)
  await click('清除搜索')
  await see(data[0].orderId)
  await click('校验本条')
  await see('校验通过')
  await inside(q('.good:visible').first())
  if (m) await click('数据')
  const obj = JSON.parse(await read('待校验数据'))
  delete obj.customer.email
  await fill('待校验数据', JSON.stringify(obj, null, 2))
  await click('开始校验')
  await see('缺少必填字段 email')
  await inside(btn('定位到数据'))
  await shot('missing')
  await click('定位到数据')
  await wait(100)
  let highlighted = await p.evaluate(() => getSelection().toString())
  assert.deepEqual(JSON.parse(highlighted), obj.customer)
  await nav('测试资料生成')
  await click('校验整批')
  await click('取消')
  await nav('Schema 校验')
  assert.equal(JSON.parse(await read('待校验数据')).customer.email, undefined)
  await nav('测试资料生成')
  await click('校验整批')
  await click('替换并打开')
  await see('校验通过')
  assert.equal(JSON.parse(await read('待校验数据')).length, 30)
  log('batch, transfer, location, cancel')
}
