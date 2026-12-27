module.exports = async ({ p, q, nav, see, click, assert, shot, log }) => {
  await nav('工具总览')
  await q('[data-open=date-calc]:visible').click()
  const native = q('main>section:visible .native')
  const dates = native.locator('input[type=date]')
  for (const pair of [
    ['2026-03-08', '2026-03-10'],
    ['2026-03-10', '2026-03-08'],
  ]) {
    await dates.first().fill(pair[0])
    await dates.last().fill(pair[1])
    await click('计算日期差')
    const total = await native.getByText('总计天数', { exact: true }).locator('..').innerText()
    assert.match(total, /2 天/, 'DST must not change the calendar date span')
    assert.match(await native.getByText('工作日', { exact: true }).locator('..').innerText(), /2 天/)
  }
  await dates.first().fill('')
  await native.getByText('总计天数', { exact: true }).waitFor({ state: 'hidden' })
  assert(await native.getByRole('button', { name: '计算日期差' }).isDisabled())
  const mode = (name) => native.getByRole('radio', { name }).click()
  await mode('日期加法')
  const units = async (name) => {
    await native.getByRole('combobox').click()
    await p.getByRole('option', { name, exact: true }).click()
  }
  await dates.first().fill('2024-01-31')
  await units('月')
  await click('计算结果')
  await see('2024-02-29')
  await see('星期四')
  await mode('日期减法')
  await native.getByText('结果日期', { exact: true }).waitFor({ state: 'hidden' })
  await dates.first().fill('2024-02-29')
  await units('年')
  await click('计算结果')
  await see('2023-02-28')
  await shot('calendar-end')
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await native.locator('input[type=number]').fill('1.5')
  assert(await native.getByRole('button', { name: '计算结果' }).isDisabled())
  await native.locator('input[type=number]').fill('99999')
  await click('计算结果')
  await see('超出日期范围')
  log('DST both directions, month end, leap year, cleared date and bounds')
}
