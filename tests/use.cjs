const baseURL = process.env.TEST_URL || 'http://127.0.0.1:4517/'
const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
const url = baseURL
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 810 } }),
      wait = (t) => p.waitForTimeout(t),
      q = (s) => p.locator(s)
    p.setDefaultTimeout(5000)
    p.on('pageerror', (e) => console.log('ERROR', e.message.slice(0, 90)))
    p.on('console', (m) => {
      if (m.type() === 'error') console.log('WARN', m.text().slice(0, 90))
    })
    await p.goto(url)
    await q('[data-open]').first().waitFor()
    const v = q('main>section:visible'),
      n = v.locator('.native:visible'),
      get = (s) => n.locator(s),
      click = (name) => v.getByRole('button', { name, exact: true }).first().click(),
      fill = (s, t) => get(s).first().fill(t),
      txt = (t) => fill('textarea:visible', t),
      inp = (t) => fill('input:visible', t),
      raw = () => n.innerText(),
      last = () => get('textarea:visible').last().inputValue(),
      see = (t) => n.getByText(t, { exact: false }).first().waitFor(),
      editor = async (text) => {
        const ed = get('.cm-content').first()
        await ed.click()
        await p.keyboard.press('ControlOrMeta+a')
        await p.keyboard.insertText(text)
        await wait(120)
      }
    const ids = (await q('[data-open]').evaluateAll((els) => els.map((e) => e.dataset.open))).slice(7)
    assert.equal(ids.length, 33)
    for (let id of ids) {
      if (process.argv.length > 2 && !process.argv.includes(id)) continue
      try {
        await q('[data-open="' + id + '"]').click()
        await n.waitFor()
        await wait(150)
        switch (id) {
          case 'textdiff': {
            const a = await get('.cm-content').first().innerText()
            await click('交换')
            await wait(120)
            assert.notEqual(await get('.cm-content').first().innerText(), a)
            break
          }
          case 'json2code':
            await v.getByRole('radio', { name: 'Python' }).click()
            await see('dataclass')
            break
          case 'yaml':
            await editor('a:\n  - 2\n  - 4')
            await click('YAML → JSON')
            await wait(180)
            assert.deepEqual(JSON.parse(await get('.cm-content').last().innerText()), { a: [2, 4] })
            break
          case 'markdown':
            await txt('# Willow7')
            await n.getByRole('heading', { name: 'Willow7' }).waitFor()
            await n.getByRole('radio', { name: 'HTML' }).click()
            await txt('# Willow8')
            await see('Willow8')
            break
          case 'sql':
          case 'xml':
          case 'beautifier':
            await editor(
              id === 'sql'
                ? 'select id from sample7'
                : id === 'xml'
                  ? '<sample7><x>5</x></sample7>'
                  : '<p>sample7</p>',
            )
            await click(id === 'beautifier' ? '美化' : '格式化')
            await wait(180)
            assert.match(await get('.cm-content').last().innerText(), /sample7/i)
            break
          case 'regex':
            await inp('A[0-9]')
            await editor('A1 B2 A3')
            await see('2 个匹配')
            break
          case 'url':
          case 'base64':
          case 'html-entities':
          case 'unicode':
            await txt('中文&')
            await click(id === 'unicode' ? '转义' : '编码')
            assert((await last()).length > 4)
            break
          case 'jwt': {
            const enc = (x) => Buffer.from(JSON.stringify(x)).toString('base64url')
            await txt(enc({ typ: 'JWT' }) + '.' + enc({ name: '小荷' }) + '.c2FtcGxl')
            await click('解码')
            await see('小荷')
            break
          }
          case 'hash':
            await txt('abc')
            await click('生成 Hash')
            await see('ba7816bf')
            await click('MD5')
            await txt('abc')
            await click('生成 MD5')
            assert((await last()).startsWith('90015098'))
            break
          case 'aes':
          case 'hmac':
          case 'rsa':
            await click(id === 'rsa' ? '生成密钥对' : '生成')
            await wait(id === 'rsa' ? 750 : 110)
            await get('textarea[placeholder*="输入要"]').first().fill('demo')
            await click(id === 'hmac' ? '生成 HMAC' : '加密')
            await wait(300)
            assert((await last()).length >= 16)
            break
          case 'key-gen':
            await click('生成密钥')
            assert.equal((await last()).length, 64)
            break
          case 'uuid':
            await click('生成 UUID')
            assert.match(await raw(), /[a-f\d]{8}-[a-f\d]{4}-4/)
            break
          case 'password':
            await click('生成')
            await wait(130)
            assert((await get('code').count()) > 0)
            break
          case 'qrcode':
            await txt('sample7')
            await get('img').waitFor()
            assert((await get('img').getAttribute('src')).startsWith('data:image/png'))
            break
          case 'timestamp':
            await inp('1772953200000')
            await click('转换')
            await see('2026')
            break
          case 'date-calc':
            await inp('2026-03-01')
            await get('input').nth(1).fill('2026-03-08')
            await click('计算日期差')
            await see('7 天')
            break
          case 'cron':
            await inp('0 9 * * 1')
            await click('解析')
            await see('0 9 * * 1')
            await see('未来 10 次执行时间')
            await inp('0 0 L * *')
            await click('解析')
            await see('未来 10 次执行时间')
            await see('最后一天')
            await inp('*/0 * * * *')
            await click('解析')
            await see('步长为正整数')
            assert.equal(await n.getByText(/未来 10 次执行时间/).count(), 0)
            break
          case 'base-converter':
            await get('input').nth(2).fill('10')
            assert.equal(await get('input').first().inputValue(), '1010')
            await get('input').last().fill('-0x20000000000001')
            assert.equal(await get('input').nth(2).inputValue(), '-9007199254740993')
            await get('input').first().fill('0b1100')
            assert.equal(await get('input').nth(2).inputValue(), '12')
            break
          case 'unit':
            await inp('1000')
            assert.equal(Number(await get('input').last().inputValue()), 1)
            break
          case 'color':
            await get('input').nth(1).fill('#FF0000')
            await see('255, 0, 0')
            break
          case 'image-base64':
          case 'image-convert':
          case 'exif':
            await get('input[type=file]').first().setInputFiles('preview/home-360.png')
            await wait(320)
            if (id === 'image-convert') {
              await click('转换')
              await n.getByRole('button', { name: '下载', exact: true }).waitFor()
            } else if (id === 'exif') {
              await see('元数据信息')
            } else assert((await last()).length > 100)
            break
          case 'port-check':
            await inp('https://example.org:9090/test')
            await see('9090')
            await n.getByRole('tab', { name: '本地端口检测命令' }).click()
            await see('127.0.0.1')
            break
          case 'cidr':
            await inp('192.0.2.17')
            await see('192.0.2.0/24')
            await n.getByRole('combobox').click()
            await p.getByRole('option', { name: /^\/0 / }).click()
            await see('0.0.0.0/0')
            await n.getByRole('combobox').click()
            await p.getByRole('option', { name: /^\/31 / }).click()
            await see('192.0.2.16/31')
            await get('input').nth(1).fill('192.0.2.17')
            await txt('0.0.0.0/0\n192.0.2.0/31\n192.0.2.17a/32')
            await click('检测归属')
            for (const status of ['包含', '不包含', '格式无效'])
              await n.getByText(status, { exact: true }).waitFor()
            break
          case 'chmod': {
            const v = await get('input:visible').first().inputValue()
            await get('[role=checkbox]').first().click()
            assert.notEqual(await get('input:visible').first().inputValue(), v)
            break
          }
          default:
            throw Error('missing')
        }
        console.log('PASS', id)
      } catch (e) {
        console.log(
          'FAIL',
          id,
          e.name,
          e.stack.split('\n').find((s) => s.includes('use.cjs')) || '',
          e.name === 'TimeoutError' ? e.message.slice(0, 130) : '',
        )
      }
      await p.goBack()
      await q('.toolgrid').waitFor()
    }
  } finally {
    await b.close()
  }
})()
