// Browser + layout check of the picture features, in demo mode (?mock). Run: node scripts/check-pictures.mjs
// Needs the dev server (default http://localhost:5181) and Edge. Screenshots go to e2e-shots/pictures/.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE ?? 'http://localhost:5181'
const OUT = 'e2e-shots/pictures'
mkdirSync(OUT, { recursive: true })
const SIZES = [[390, 844], [360, 640]]
let fails = 0
const fail = (m) => (fails++, console.log('  FAIL', m))

/** Scroll the page/sheet body to its end and compare last content with the bottom bar (and first content with the top bar). */
async function measure(page, label, scope) {
  const r = await page.evaluate(async (scope) => {
    const vis = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 }
    const BARS = 'nav.nav, .sheet-foot, .add-foot, .topbar, .act-head, .sheet-top'
    const leaf = (el) => el.children.length === 0 || el.matches('img,svg,button,input,p,h1,h2,li')
    const lastBottom = (root) => {
      let m = -Infinity
      for (const el of root.querySelectorAll('*')) {
        if (!vis(el) || getComputedStyle(el).position === 'fixed' || el.closest(BARS)) continue
        if (leaf(el)) m = Math.max(m, el.getBoundingClientRect().bottom)
      }
      return m
    }
    const firstTop = (root) => {
      let m = Infinity
      for (const el of root.querySelectorAll('*')) {
        if (!vis(el) || el.closest(BARS)) continue
        if (leaf(el)) m = Math.min(m, el.getBoundingClientRect().top)
      }
      return m
    }
    const out = {}
    const sheetEl = scope === 'sheet' ? [...document.querySelectorAll('div.sheet')].pop() : null
    const sheet = sheetEl ? sheetEl.querySelector('.sheet-body') : null
    const root = sheet ?? document.querySelector('main.content') ?? document.body
    // the page scrolls in the window, except Activity/Insights where a list inside scrolls
    let scroller = sheet ?? document.scrollingElement
    if (!sheet) {
      const inner = [...root.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY))
      if (inner) scroller = inner
    }
    const topBar = sheetEl ? sheetEl.querySelector('.sheet-top') : (document.querySelector('.act-head') ?? document.querySelector('.topbar'))
    const botBar = sheetEl ? sheetEl.querySelector('.sheet-foot') : (document.querySelector('.add-foot') ?? document.querySelector('nav.nav'))
    scroller.scrollTop = 0
    await new Promise((r) => setTimeout(r, 150))
    if (topBar) { out.topBarBottom = topBar.getBoundingClientRect().bottom; out.firstTop = !sheetEl && topBar.matches('.page > .topbar') && topBar.nextElementSibling ? topBar.nextElementSibling.getBoundingClientRect().top : firstTop(root) }
    scroller.scrollTop = scroller.scrollHeight
    await new Promise((r) => setTimeout(r, 250))
    out.scroller = scroller === document.scrollingElement ? 'window' : scroller.className
    out.scrolled = Math.round(scroller.scrollTop)
    out.last = lastBottom(root)
    out.botBarTop = botBar ? botBar.getBoundingClientRect().top : innerHeight
    out.hasBar = !!botBar
    out.hScroll = document.documentElement.scrollWidth - innerWidth
    scroller.scrollTop = 0
    return out
  }, scope)
  const gapBot = r.botBarTop - r.last
  const gapTop = r.topBarBottom != null ? r.firstTop - r.topBarBottom : null
  console.log(`  ${label} [${r.scroller} ${r.scrolled}]: last=${r.last.toFixed(1)} bottomBar=${r.botBarTop.toFixed(1)}${r.hasBar ? '' : '(viewport)'} gap=${gapBot.toFixed(1)}` + (gapTop != null ? ` | first=${r.firstTop.toFixed(1)} topBar=${r.topBarBottom.toFixed(1)} gap=${gapTop.toFixed(1)}` : '') + (r.hScroll > 1 ? ` | HSCROLL ${r.hScroll}` : ''))
  if (gapBot < -2) fail(`${label}: content overlaps bottom bar by ${(-gapBot).toFixed(1)}px`)
  if (gapTop != null && gapTop < -2) fail(`${label}: content overlaps top bar by ${(-gapTop).toFixed(1)}px`)
  if (r.hScroll > 1) fail(`${label}: horizontal scroll ${r.hScroll}px`)
}

/** Every <img> on the page has loaded (and has size). */
async function imagesOk(page, label) {
  const bad = await page.evaluate(() => [...document.images].filter((i) => i.src && (!i.complete || i.naturalWidth === 0)).map((i) => i.src.slice(0, 80)))
  if (bad.length) fail(`${label}: broken images ${bad.join(', ')}`)
}

/** Open a page and wait for the splash screen to leave. */
async function go(page, url) {
  await page.goto(url)
  await page.locator('.splash').first().waitFor({ state: 'detached', timeout: 20000 }).catch(() => {})
  await page.waitForTimeout(300)
}

const pickerOpen = (page) => page.getByRole('tablist', { name: 'Kinds of picture' }).count()

async function run(w, h) {
  const tag = `${w}x${h}`
  console.log(`== ${tag}`)
  const b = await chromium.launch({ channel: 'msedge', headless: true })
  const page = await b.newPage({ viewport: { width: w, height: h } })
  await page.addInitScript(() => localStorage.setItem('manna.seenVersion', '9.9.9'))
  const errs = []
  page.on('pageerror', (e) => errs.push(e.message))
  const shot = (n) => page.screenshot({ path: `${OUT}/${tag}-${n}.png` })
  try {
    // Insights
    await go(page, `${BASE}/activity?mock&v=insights`)
    await page.getByText('What you buy most').waitFor({ timeout: 20000 })
    await page.waitForTimeout(500)
    await shot('1-insights')
    await measure(page, 'insights', 'page')
    await imagesOk(page, 'insights')

    // place sheet and its picker
    const placeSection = page.locator('section', { has: page.getByText('Where you spend the most') })
    await placeSection.locator('button').first().click()
    await page.locator('.party-sheet').waitFor()
    await page.waitForTimeout(500)
    await shot('2-place-sheet')
    await measure(page, 'place sheet', 'sheet')
    await page.locator('.party-hero-photo').click()
    await page.getByRole('tablist', { name: 'Kinds of picture' }).waitFor()
    for (const t of ['Icons', 'Logos', 'My gallery', 'Photo']) {
      await page.getByRole('tab', { name: t }).click()
      await page.waitForTimeout(400)
      await shot(`3-picker-${t.toLowerCase().replace(' ', '-')}`)
      await measure(page, `picker ${t}`, 'sheet')
      await imagesOk(page, `picker ${t}`)
    }
    await page.getByRole('tab', { name: 'Logos' }).click()
    await page.waitForTimeout(300)
    const logo = page.locator('.sheet .pic-pick').first()
    const logoName = await logo.getAttribute('aria-label')
    await logo.click()
    await page.waitForTimeout(800)
    await shot('4-after-logo-pick')
    console.log(`  picked logo: ${logoName}; picker still open after pick: ${await pickerOpen(page)}`)
    if (await pickerOpen(page)) await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    await shot('5-place-sheet-after')
    console.log(`  place sheet hero images/svgs: ${await page.locator('.party-hero-photo img, .party-hero-photo svg').count()}`)
    await imagesOk(page, 'place sheet after pick')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(400)

    // Gallery
    await go(page, `${BASE}/gallery?mock`)
    await page.waitForTimeout(1200)
    await shot('10-gallery')
    await measure(page, 'gallery', 'page')
    await imagesOk(page, 'gallery')

    // Add form
    await go(page, `${BASE}/add?mock`)
    await page.locator('#amount').fill('250')
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByRole('button', { name: /^Food/ }).first().click()
    await page.locator('#place').fill('Jollibee')
    await page.waitForTimeout(500)
    await shot('6-add-place')
    await measure(page, 'add what-step', 'page')
    const tile = await page.locator('.party-photo').first().innerHTML()
    console.log(`  place field tile has image/svg: ${/<img|<svg/.test(tile)}`)
    await imagesOk(page, 'add place')
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByRole('button', { name: 'Break down this total' }).click()
    await page.getByLabel('Item 1 name').fill('Rice 5kg')
    await page.waitForTimeout(500)
    await shot('7-add-items')
    await measure(page, 'add where-step', 'page')
    const itile = await page.locator('.item-line .item-pic').first().innerHTML()
    console.log(`  item tile has image/svg: ${/<img|<svg/.test(itile)}`)
    await imagesOk(page, 'add items')
    // entry picture row: open the picker and choose the first picture
    await page.getByRole('button', { name: 'Choose a picture', exact: true }).click()
    await page.getByRole('tablist', { name: 'Kinds of picture' }).waitFor()
    await page.waitForTimeout(300)
    await shot('8-add-entry-picker')
    await measure(page, 'entry picker', 'sheet')
    await page.locator('.sheet .icon-pick, .sheet .pic-pick').first().click()
    await page.waitForTimeout(600)
    if (await pickerOpen(page)) await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    await shot('9-add-entry-picture-set')

    // Activity rows + entry sheet
    // save it (the item's amount makes the breakdown add up), which lands on Activity in the same session
    await page.getByLabel('Item 1 amount').fill('250')
    await page.getByRole('button', { name: 'Save expense' }).click()
    await page.locator('nav.nav').getByRole('link', { name: 'Activity' }).click()
    await page.locator('.act-list button', { hasText: /Jollibee.*250|250.*Jollibee/s }).first().waitFor({ timeout: 15000 })
    await page.waitForTimeout(1200)
    await shot('11-activity')
    await measure(page, 'activity', 'page')
    await imagesOk(page, 'activity')
    await page.locator('.act-list button', { hasText: /Jollibee.*250|250.*Jollibee/s }).first().click()
    await page.waitForTimeout(700)
    await shot('12-entry-sheet')
    await measure(page, 'entry sheet', 'sheet')
    await imagesOk(page, 'entry sheet')
  } catch (e) {
    fail(`${tag}: ${e.message.split('\n')[0]}`)
    await shot('zz-failure').catch(() => {})
  }
  if (errs.length) fail(`${tag}: page errors ${errs.join(' | ')}`)
  await b.close()
}

for (const [w, h] of SIZES) await run(w, h)
console.log(fails ? `\n${fails} FAILURE(S)` : '\nALL PASS')
process.exit(fails ? 1 : 0)
