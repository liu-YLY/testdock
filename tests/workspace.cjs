const baseURL = process.env.TEST_URL || 'http://127.0.0.1:4517/'
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const url = baseURL
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const p = await browser.newPage({ viewport: { width: 1360, height: 850 }, colorScheme: 'dark' })
  const q = (s) => p.locator(s),
    btn = (name) => p.getByRole('button', { name, exact: true }).first(),
    click = (name) => btn(name).click(),
    shot = (name) => p.screenshot({ path: 'preview/' + name + '.png' })
  const visible = (sel) => q('section:visible ' + sel)
  const errors = [],
    requests = []
  await p.route(/^https?:/, (route) => {
    const target = route.request().url()
    if (!target.startsWith(url)) {
      errors.push(target)
      return route.abort()
    }
    requests.push(target)
    return route.continue()
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.setDefaultTimeout(6000)
  await p.addInitScript(() => {
    window.jobs = 0
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        window.jobs++
      }
      terminate() {
        window.jobs--
        super.terminate()
      }
    }
  })
  const open = async (id) => {
    await q('[data-open="' + id + '"]:visible').click()
    await visible('h1').waitFor()
  }
  const search = async (term) => {
    await p.keyboard.press('Control+k')
    await p.getByRole('searchbox').fill(term)
    await p.keyboard.press('Enter')
  }
  const menu = q('aside')
  const home = () => menu.getByRole('button', { name: '工具总览' }).click()
  try {
    await p.goto(url)
    await q('.dark .trio').waitFor()
    assert(!requests.some((s) => /worker|mermaid|sql-formatter|json-compute|Data-|JsonTool-/.test(s)))
    console.log('PASS initial assets', requests.length)
    await click('自定义')
    await q('dialog select').first().selectOption('timestamp')
    await click('保存')
    await click('收藏JSON 格式化')
    await click('文本与代码')
    await p.reload()
    await q('aside [aria-expanded=true]').waitFor()
    assert.match(await q('.trio button').first().innerText(), /时间戳转换/)
    await q('.trio button').first().click()
    await visible('.native input').first().waitFor()
    const clock = visible('.native')
    const stamp = await clock.innerText()
    await p.waitForTimeout(1210)
    assert.notEqual(await clock.innerText(), stamp)
    await home()
    const frozen = q('[data-page=timestamp] .native')
    const before = await frozen.textContent()
    const count = requests.length
    await p.waitForTimeout(2100)
    assert.equal(await frozen.textContent(), before)
    assert.equal(requests.length, count)
    await shot('workspace-dark')
    console.log('PASS shortcuts, favorites, navigation, clock inactive and no idle traffic')
    await search('geshihua')
    await visible('.cm-content').first().waitFor()
    assert(p.url().endsWith('#format'))
    await click('清空原始 JSON')
    await click('撤销替换原始 JSON')
    await click('格式化')
    await click('查找原始 JSON')
    await visible('.cm-search input').first().fill('Seattle')
    await p.keyboard.press('Enter')
    await visible('.cm-searchMatch').first().waitFor()
    await shot('search-dark')
    await p.keyboard.press('Escape')
    await visible('input[type=file]')
      .first()
      .setInputFiles({ name: 'oversize.json', mimeType: 'application/json', buffer: Buffer.alloc(2097153) })
    await p
      .getByText(/文件过大/)
      .first()
      .waitFor()
    await visible('input[type=file]')
      .first()
      .setInputFiles({
        name: 'large.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ long: 'v'.repeat(190000), end: 'sample' })),
      })
    await p.getByText('本地文件', { exact: true }).first().waitFor()
    await click('格式化')
    await visible('.outputfmt .cm-content').waitFor()
    const download = p.waitForEvent('download')
    await click('下载 JSON')
    assert.equal(JSON.parse(require('fs').readFileSync(await (await download).path(), 'utf8')).end, 'sample')
    console.log('PASS editor search, undo, rejection, file import and downloaded output')
    await search('ewm')
    await visible('textarea').first().waitFor()
    assert(p.url().endsWith('#qrcode'))
    await home()
    await q('.homebar select').selectOption('light')
    await p.reload()
    await q('.light .trio').waitFor()
    await click('折叠或展开导航')
    await p.reload()
    await q('.compact .trio').waitFor()
    await click('折叠或展开导航')
    await q('.homebar select').selectOption('system')
    await p.emulateMedia({ colorScheme: 'light' })
    await q('.light .trio').waitFor()
    await p.emulateMedia({ colorScheme: 'dark' })
    await q('.dark .trio').waitFor()
    await open('data')
    await p.getByText('Danial Heller').first().waitFor()
    await shot('data-dark')
    await q('.config input').fill('1000')
    // Hold one job open long enough to exercise the slow-job controls.
    await p.evaluate(() => {
      const post = Worker.prototype.postMessage
      Worker.prototype.postMessage = function () {
        Worker.prototype.postMessage = post
      }
    })
    const top = (await q('.profiles').boundingBox()).y
    await click('生成资料')
    await q('.config progress').waitFor()
    assert.equal(await p.evaluate(() => window.jobs), 1)
    assert.equal((await q('.profiles').boundingBox()).y, top)
    await click('取消生成')
    await p.waitForFunction(() => window.jobs === 0)
    await p.getByText('Danial Heller').first().waitFor()
    await btn('生成资料').evaluate(async (button) => {
      button.click()
      await Promise.resolve()
      document.querySelector('aside .nav').click()
    })
    await q('.trio:visible').waitFor()
    assert.equal(await p.evaluate(() => window.jobs), 0)
    await open('base64')
    await visible('textarea').first().fill('预览')
    await click('编码')
    await click('交换')
    await click('解码')
    assert.equal(await visible('textarea').last().inputValue(), '预览')
    await click('清空')
    await click('撤销清空')
    assert.equal(await visible('textarea').first().inputValue(), Buffer.from('预览').toString('base64'))
    await home()
    await open('image-convert')
    const file = visible('input[type=file]')
    await file.setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(10485761) })
    await visible('[role=alert]').waitFor()
    await file.setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('bad') })
    await p.getByText(/无法识别图片/).waitFor()
    await file.setInputFiles('preview/workspace-dark.png')
    await visible('img').first().waitFor()
    await click('转换')
    await btn('下载').waitFor()
    await home()
    await click('清空会话')
    await click('确认清空')
    await q('.trio:visible').waitFor()
    assert.equal(await q('main>section').count(), 1)
    await click('使用帮助')
    await click('数据来源与开源许可')
    await q('dialog .notice').waitFor()
    assert.match(await q('dialog .notice').innerText(), /MIT License/)
    await p.keyboard.press('Escape')
    await p.getByText('本次内容已清空', { exact: true }).waitFor({ state: 'hidden' })
    await p.setViewportSize({ width: 360, height: 780 })
    await shot('mobile-dark')
    assert.deepEqual(errors, [])
    console.log('PASS theme, cancellation, encoding, image recovery, reset and licenses')
  } catch (e) {
    await shot('workspace-failure')
    console.log(errors)
    throw e
  } finally {
    await browser.close()
  }
})()
