const baseURL = process.env.TEST_URL || 'http://127.0.0.1:4517/'
const pw = require('playwright')
;(async () => {
  const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const fs = require('node:fs'),
      assert = require('node:assert/strict')
    const url = baseURL + '#data'
    let failed = 0
    for (let file of process.argv.slice(2)) {
      for (let width of file === 'screens' ? [1280, 390, 1024, 768, 320, 1440] : [1280, 360]) {
        let context = await b.newContext({
            timezoneId: file === 'calendar9' ? 'America/New_York' : undefined,
            viewport: { width, height: { 1280: 720, 390: 844, 360: 667, 320: 640 }[width] || 900 },
          }),
          p = await context.newPage(),
          errors = []
        p.setDefaultTimeout(6800)
        await p.addInitScript(() => {
          Object.defineProperty(navigator, 'clipboard', {
            value: {
              writeText: async (text) => {
                window.copied = text
              },
            },
          })
        })
        p.on('pageerror', (e) => errors.push(e.message))
        p.on('request', (r) => {
          if (r.url().startsWith('http') && !r.url().startsWith(baseURL)) errors.push('external request')
        })
        const q = (s) => p.locator(s),
          role = (r, name) => p.getByRole(r, { name, exact: true }).first(),
          btn = (n) => role('button', n),
          click = (n) => btn(n).click(),
          nav = async (n) => {
            if (width <= 980) await click('工具导航')
            await p.locator('aside').getByRole('button', { name: n, exact: true }).click()
          },
          fill = async (s, v) => {
            const field = role('textbox', s)
            if (!(await field.evaluate((e) => e.isContentEditable))) return field.fill(v)
            await field.click()
            await p.keyboard.press('ControlOrMeta+a')
            if (v) await p.keyboard.insertText(v)
            else await p.keyboard.press('Backspace')
            await wait(100)
          },
          select = (s, v) => role('combobox', s).selectOption(v),
          read = async (s) => {
            const copy = q('section:visible .editor button[title="复制' + s + '"]')
            if (s === '场景名称' || s === '响应 JSON') return role('textbox', s).inputValue()
            await copy.waitFor({ state: 'attached' })
            // The other pane may be hidden on mobile. Read via the same export action.
            await copy.evaluate((el) => {
              window.copied = undefined
              el.click()
            })
            return p.evaluate(() => window.copied)
          },
          see = async (s) =>
            q('main>section:visible')
              .getByText(s, { exact: false })
              .filter({ visible: true })
              .first()
              .waitFor(),
          wait = (n) => p.waitForTimeout(n),
          fresh = async () => {
            await p.goto(url)
            await p.reload()
            await see('Danial Heller')
          },
          shot = async (n, full = false) => {
            await wait(80)
            await p.screenshot({ path: 'preview/' + n + '-' + width + '.png', fullPage: full })
          },
          inside = async (l) => {
            const a = await l.boundingBox()
            assert(
              a && a.y >= 0 && a.y + a.height <= p.viewportSize().height,
              'not within viewport ' + JSON.stringify(a),
            )
          },
          log = (...msg) => console.log(file, width, ...msg)
        try {
          await fresh()
          await require('./' + file + '.cjs')({
            q,
            role,
            btn,
            click,
            nav,
            fill,
            select,
            read,
            see,
            wait,
            fresh,
            shot,
            inside,
            log,
            p,
            width,
            m: width < 700,
            assert,
          })
          assert.deepEqual(errors, [])
          log('PASS')
        } catch (e) {
          failed++
          log(
            'FAIL',
            e.message.slice(0, 440),
            e.stack
              .split('\n')
              .filter((x) => x.includes(file + '.cjs'))
              .slice(0, 1),
            errors,
          )
          await shot('fail-' + file)
        } finally {
          await context.close()
        }
      }
    }
    if (failed) process.exitCode = 1
  } finally {
    await b.close()
  }
})()
