const baseURL = process.env.TEST_URL || 'http://127.0.0.1:4517/'
const { chromium } = require('playwright'),
  assert = require('node:assert/strict')
const url = baseURL
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    await Promise.all(
      [1440, 360, 768, 320].map(async (width) => {
        const p = await b.newPage({
            colorScheme: [768, 320].includes(width) ? 'dark' : 'light',
            viewport: { width, height: width < 500 ? 780 : 920 },
          }),
          wait = (n) => p.waitForTimeout(n),
          q = (s) => p.locator(s)
        p.setDefaultTimeout(6000)
        p.on('pageerror', (e) => console.log('ERROR', e.message.slice(0, 170)))
        p.on('console', (m) => {
          if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 175))
        })
        p.on('request', (r) => {
          if (r.url().startsWith('http') && !r.url().startsWith(baseURL))
            console.log('EXTERNAL', r.url().slice(0, 80))
        })
        await p.goto(url)
        await q('.toolgrid').waitFor()
        await p.screenshot({ path: 'preview/home-' + width + '.png' })
        const ids = await q('[data-open]').evaluateAll((es) => es.map((e) => e.dataset.open))
        assert.equal(ids.length, 40)
        console.log('start', width, ids.length)
        for (let id of ids) {
          await q('[data-open="' + id + '"]').click()
          let native = q('section:visible .native:visible')
          await q('section:visible h1').waitFor()
          await wait(120)
          if (await native.count())
            await native
              .locator('button,input,textarea,canvas')
              .first()
              .waitFor({ state: 'attached', timeout: 5000 })
          await wait(80)
          let data = await p.evaluate(() => {
            let el = document.querySelector('main > section:not([hidden])'),
              r = el.querySelector('.native') || el
            return [
              document.documentElement.scrollWidth,
              el.innerText.length,
              r.innerText.slice(0, 95).replace(/\s+/g, ' '),
              [...r.querySelectorAll('input,textarea,.cm-content')]
                .filter((e) => e.offsetWidth)
                .map((e) => e.placeholder || e.type || 'CM')
                .join(',')
                .slice(0, 68),
            ]
          })
          if (data[0] > width || data[1] < 18) throw Error(['CHECK', width, id, ...data].join(' '))
          if (!(await p.title()).endsWith(' · 测栈 TestDock')) throw Error('identity ' + id)
          if (width === 1440) console.log('OPEN', id, data[0], data[1])
          if (
            [1440, 360].includes(width) &&
            [
              'sql',
              'json2code',
              'uuid',
              'yaml',
              'base64',
              'qrcode',
              'time',
              'data',
              'mock',
              'format',
              'textdiff',
            ].includes(id)
          )
            await p.screenshot({ path: 'preview/ui-' + id + '-' + width + '.png' })
          await p.goBack()
          await q('.toolgrid').waitFor()
        }
        console.log('DONE', width)
        await p.close()
      }),
    )
  } finally {
    await b.close()
  }
})()
