module.exports = async ({ p, nav, q, click, see, shot, assert, log }) => {
  const native = q('main>section:visible .native')
  const send = async (name, label = '发送到') => {
    await click(label)
    await q('.send-options:visible').getByRole('button', { name, exact: true }).click()
  }
  await nav('工具总览')
  await q('[data-open=image-convert]:visible').click()
  const image = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 160
    const g = c.getContext('2d')
    g.fillStyle = '#ff0000'
    g.fillRect(0, 0, 160, 160)
    return c.toDataURL().split(',')[1]
  })
  await native
    .locator('input[type=file]')
    .setInputFiles({ name: 'demo.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') })
  await native.getByRole('combobox').click()
  await p.getByRole('option', { name: 'PNG' }).click()
  await native.getByRole('slider').last().press('ArrowRight')
  await click('转换')
  await native.getByRole('button', { name: '下载' }).waitFor()
  const pixels = () =>
    native
      .locator('img')
      .last()
      .evaluate(async (img) => {
        await img.decode()
        const c = document.createElement('canvas')
        c.width = img.naturalWidth
        c.height = img.naturalHeight
        const g = c.getContext('2d')
        g.drawImage(img, 0, 0)
        return [
          c.width,
          c.height,
          ...g.getImageData(5, 5, 1, 1).data,
          ...g.getImageData(c.width - 5, 5, 1, 1).data,
        ]
      })
  assert.deepEqual(await pixels(), [100, 50, 255, 0, 0, 255, 0, 0, 0, 0])
  await native.getByRole('combobox').click()
  await p.getByRole('option', { name: 'JPEG' }).click()
  assert.equal(await native.getByRole('button', { name: '下载' }).count(), 0)
  await click('转换')
  await native.getByRole('button', { name: '下载' }).waitFor()
  const [width, height, r, g, b, a, ...white] = await pixels()
  assert(
    width === 100 && height === 50 && r > 245 && g < 10 && b < 10 && a === 255 && white.every((v) => v > 245),
  )
  const download = p.waitForEvent('download')
  await click('下载')
  const file = await download
  assert.equal(file.suggestedFilename(), 'demo.jpg')
  const data = require('fs').readFileSync(await file.path())
  assert.equal(data.subarray(0, 3).toString('hex'), 'ffd8ff')
  await p.evaluate(() => window.scrollTo(0, 0))
  await shot('image-result', true)
  await send('图片转 Base64')
  await see('demo.jpg')
  await native.locator('textarea').last().waitFor()
  assert.equal(
    await native.locator('textarea').last().inputValue(),
    'data:image/jpeg;base64,' + data.toString('base64'),
  )
  await send('图片元数据')
  await see('100 × 50')
  await send('图片格式转换')
  await click('取消')
  await see('100 × 50')
  await click('返回图片转 Base64')
  await click('返回图片格式转换')
  await send('图片元数据', '发送原图')
  await click('替换并打开')
  await see('320 × 160')
  await see('demo.png')
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert(
    !(await p.evaluate(() =>
      JSON.stringify([location.href, localStorage, sessionStorage]).includes('demo.png'),
    )),
  )
  log('PNG transparency, resize, JPEG white matte and bytes, original vs converted file')
}
