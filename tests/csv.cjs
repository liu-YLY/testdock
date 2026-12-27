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
  await nav('CSV / TSV 对账')
  if (!m) await see('字段变化')
  const left = 'id\tregion\tamount\n001\tUS\t120\n002\tUK\t100\n002\tCA\t101\n003\tDE\t31',
    right = left.replace('101', '105')
  await fill('基准表', left)
  if (m) await click('对照表')
  await fill('对照表', right)
  await click('id')
  await click('开始对账')
  await see('部分完成')
  await see('基准表 2 行 · 对照表 2 行')
  await inside(q('.report:visible .bar b'))
  await shot('partial', true)
  await click('查看原行')
  await see('CA')
  await click('region')
  await click('开始对账')
  await see('已比较 4 对')
  await see('变化 1')
  await shot('compound', true)
  if (m) await click('对照表')
  await fill('对照表', right.replace('105', '120'))
  await see('匹配键已保留')
  assert.deepEqual(await q('.keybar button.active').allInnerTexts(), ['id', 'region'])
  await click('开始对账')
  await see('变化 1')
  await see('120')
  if (m) await click('对照表')
  await fill('对照表', right.replace('region', 'country'))
  await see('原匹配键不可用')
  assert(await btn('开始对账').isDisabled())
  await shot('lostkey', true)
  await click('移除失效键')
  await click('开始对账')
  await see('部分完成')
  await click('加载示例')
  await click('撤销示例')
  await see('部分完成')
  assert.deepEqual(await q('.keybar button.active').allInnerTexts(), ['id'])
  assert.match(await read('对照表'), /country/)
  log('partial reconciliation, compound keys, invalidated key')
}
