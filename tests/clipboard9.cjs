module.exports = async ({ p, nav, click, q, assert, log }) => {
  await nav('工具总览')
  await q('[data-open="base64"]:visible').click()
  const area = q('main>section:visible .native textarea')
  await area.first().fill('copy-9')
  await click('编码')
  const output = await area.last().inputValue()
  await p.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new DOMException('permission denied', 'NotAllowedError')
    }
  })
  await click('复制结果')
  await p
    .getByText(/无法自动复制/)
    .first()
    .waitFor({ timeout: 2200 })
  assert.equal(await area.last().inputValue(), output)
  await p.evaluate(() => {
    navigator.clipboard.writeText = async (value) => {
      window.copied = value
    }
  })
  await click('复制结果')
  assert.equal(await p.evaluate(() => window.copied), output)
  log('denied clipboard, preserved text and successful retry')
}
