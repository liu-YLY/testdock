module.exports = async ({ p, nav, q, click, see, read, shot, assert, m, log, wait }) => {
  const active = q('main>section:visible'),
    native = active.locator('.native')
  const open = async (id) => {
    await nav('工具总览')
    await q('[data-open=' + id + ']:visible').click()
    await native.locator('input,textarea,.cm-content').first().waitFor({ state: 'attached' })
  }
  const send = async (name) => {
    await click('发送到')
    await q('.send-options:visible').getByRole('button', { name, exact: true }).click()
  }
  const fits = async () => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const area = (n) => native.locator('textarea').nth(n)
  const input = () => native.locator('input').first()
  await open('jwt')
  const part = (v) => Buffer.from(v).toString('base64url')
  const token = (payload) => [part('{"alg":"test"}'), part(payload), 'only-for-test'].join('.')
  for (const [str, msg] of [
    ['null', '必须是 JSON 对象'],
    ['{"n":9007199254740993}', '安全整数'],
    ['{"n":1,"n":2}', '重复'],
  ]) {
    await area(0).fill(token(str))
    await click('解码')
    await see(msg)
  }
  const claims = '{"name":"林🧪","exp":0,"iat":1700000000,"nbf":-0.125}'
  await area(0).fill(token(claims))
  await click('解码')
  await see('已过期')
  await send('nbf → 时间戳转换')
  await click('转换')
  await see('1969-12-31T23:59:59.875Z')
  assert.equal(await p.getByLabel('时间戳单位').inputValue(), 'seconds')
  await click('返回JWT 解码')
  await send('格式化载荷')
  await see('去校验')
  assert.equal(await read('原始 JSON'), claims)
  await open('timestamp')
  await input().fill('123')
  await p.getByLabel('时间戳单位').selectOption('milliseconds')
  await click('转换')
  await see('1970-01-01T00:00:00.123Z')
  await fits()
  await shot('timestamp-early')
  await click('生成时间边界')
  assert.equal(await active.getByLabel('基准时间').inputValue(), '123')
  assert.equal(await active.getByLabel('输入格式').inputValue(), 'milliseconds')
  log('JWT strict payload, explicit units and epoch precision')
  const text = '首行 + & = 中文🧪\n末行'
  await open('base64')
  await native.getByRole('radio', { name: '解码' }).click()
  const decode = async (value) => {
    await area(0).fill(Buffer.from(value).toString('base64'))
    await click('解码')
    assert.equal(await area(1).inputValue(), value)
  }
  await decode(text)
  await click('发送到')
  assert.equal(await q('.send-options:visible button').count(), 2)
  await click('文本对比 · 原始文件')
  await see('首行')
  await click('返回Base64 编解码')
  await decode('新增一行\n' + text)
  await send('文本对比 · 修改后文件')
  await q('dialog')
    .getByText(/只替换这一侧/)
    .waitFor()
  await click('取消')
  await send('文本对比 · 修改后文件')
  await click('替换并打开')
  await see('+1 新增')
  await see('-0 删除')
  await native.getByRole('radio', { name: '内联' }).click()
  await native.locator('.cm-content').first().waitFor()
  assert.equal(await native.locator('.cm-content').count(), 1)
  await fits()
  await shot('text-inline')
  for (const [id, mode, action, reverse] of [
    ['url', '', '编码', '解码'],
    ['unicode', 'dec', '转义', '还原'],
    ['html-entities', '十六进制', '编码', '解码'],
  ]) {
    await open(id)
    if (mode) await native.getByRole('radio', { name: new RegExp(mode) }).click()
    await area(0).fill(text)
    await click(action)
    const encoded = await area(1).inputValue()
    if (id === 'unicode') assert(encoded.includes('&#129514;'))
    if (id === 'html-entities') assert(encoded.includes('&#x1F9EA;'))
    await click('交换')
    await click(reverse)
    assert.equal(await area(1).inputValue(), text)
  }
  await open('unicode')
  await native.getByRole('radio', { name: '编码' }).click()
  await native.getByRole('radio', { name: /仅非ASCII/ }).click()
  const literal = '路径\\文件 · \\u0041 · U+0041 · &#169;'
  await area(0).fill(literal)
  await click('转义')
  await click('交换')
  await click('还原')
  assert.equal(await area(1).inputValue(), literal)
  log('text handoff, side preservation and inline preview, Unicode round trips')
  const edit = async (index, value) => {
    await native.locator('.cm-content').nth(index).click()
    await p.keyboard.press('ControlOrMeta+a')
    await p.keyboard.insertText(value)
    await wait(100)
  }
  await open('json2code')
  await edit(0, '{"x-id":[null,true,"1",1]}')
  const code = await native.locator('.cm-content').last().innerText()
  assert(code.includes('"x-id": (null | boolean | string | number)[]'))
  await edit(0, '{"id":1,"id":2}')
  await see('重复')
  await open('yaml')
  await edit(0, 'id: 9007199254740993')
  await click('YAML → JSON')
  await see('安全范围')
  await edit(1, '{"a":1,"a":2}')
  await click('JSON → YAML')
  await see('重复')
  log('mixed code types and quoted keys, YAML precision and duplicate checks')
}
