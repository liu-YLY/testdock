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
  await nav('接口模拟')
  await click('模拟调用一次')
  await see('响应 201')
  await click('新开一轮')
  await see('还没有记录')
  await select('切换轮次', '0')
  await see('响应 201')
  await click('切换场景')
  await p
    .getByRole('dialog')
    .getByRole('button', { name: /异步导出进度/ })
    .click()
  await click('模拟调用一次')
  await click('模拟调用一次')
  await see('响应 200')
  await shot('history', true)
  await click('与上次对比')
  await see('1 处差异')
  assert.deepEqual(
    [JSON.parse(await read('基准 JSON')).progress, JSON.parse(await read('对照 JSON')).progress],
    [80, 100],
  )
  await click('返回接口模拟')
  await see('第 3 次')
  await click('编辑规则')
  await inside(btn('保存并开新一轮'))
  await shot('editor')
  await fill('响应 JSON', '{')
  await q('dialog')
    .getByRole('button', { name: /^步骤 3/ })
    .click()
  await click('保存并开新一轮')
  await see('步骤 1 的 JSON 格式有误')
  await inside(btn('保存并开新一轮'))
  await inside(q('dialog.wide .bad'))
  await shot('error')
  await p.keyboard.press('Escape')
  await q('dialog:not(.wide)').getByRole('button', { name: '取消' }).click()
  await see('步骤 1 的 JSON 格式有误')
  await p.keyboard.press('Escape')
  await click('放弃修改')
  await click('编辑规则')
  assert.equal(JSON.parse(await read('响应 JSON')).progress, 30)
  await fill('响应 JSON', '{"progress":45}')
  await click('保存并开新一轮')
  await see('还没有记录')
  await click('模拟调用一次')
  await see('45')
  await click('新建场景')
  await fill('场景名称', '回归')
  await click('添加步骤')
  await click('保存并开新一轮')
  await see('回归')
  await click('模拟调用一次')
  await see('响应 200')
  log('runs, response comparison, editor, undo and save')
}
