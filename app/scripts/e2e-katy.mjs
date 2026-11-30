// End-to-end check of KATY capture against the local stack, in headless Edge.
// Needs: npm run dev (port 5181), npx supabase start, functions serve with ANTHROPIC_API_KEY,
// and the onboarded test user test@example.com / manna-test-123. Screenshots go to ./e2e-shots.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE ?? 'http://localhost:5181'
const OUT = 'e2e-shots'
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 400, height: 860 } })
await page.addInitScript(() => localStorage.setItem('manna.seenVersion', '9.9.9'))
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` })
const fail = async (msg) => { await shot('failure'); console.error('FAIL', msg); await browser.close(); process.exit(1) }
// amounts unique to this run, so a saved card from an earlier run (or a duplicate check) can't match
const base = 100 + (Date.now() % 700)
const [LUNCH, GROCERIES, MOVED] = [base, base + 1, base + 2]
const step = async (name, fn) => { try { await fn(); console.log('PASS', name) } catch (e) { await fail(`${name}: ${e.message}`) } }

await step('sign in', async () => {
  await page.goto(`${BASE}/?mock=off`)
  await page.waitForTimeout(1500)
  if (await page.locator('input[type="password"]').count()) {
    await page.locator('input[type="email"]').fill('test@example.com')
    await page.locator('input[type="password"]').fill('manna-test-123')
    await page.locator('form button[type="submit"], form button:not([type])').last().click()
  }
  await page.getByRole('link', { name: /Tell KATY what you spent/ }).waitFor({ timeout: 15000 })
})

await step('+ opens KATY and a complete message saves', async () => {
  await page.getByRole('link', { name: /Tell KATY what you spent/ }).click()
  await page.getByLabel('Message to KATY').fill(`lunch ${LUNCH} gcash`)
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByRole('article', { name: new RegExp(`^Saved:.*${LUNCH}`) }).first().waitFor({ timeout: 60000 })
  await shot('1-saved')
})

await step('undo takes it back', async () => {
  await page.getByRole('button', { name: 'Undo' }).first().click()
  await page.getByText('Undone').first().waitFor({ timeout: 10000 })
})

await step('a missing amount asks, and the answer saves', async () => {
  await page.getByLabel('Message to KATY').fill('bought groceries at puregold')
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByRole('article', { name: /^Needs a check:/ }).first().waitFor({ timeout: 60000 })
  await shot('2-draft')
  await page.getByLabel('Message to KATY').fill(String(GROCERIES))
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByRole('article', { name: new RegExp(`^Saved:.*${GROCERIES}`) }).first().waitFor({ timeout: 60000 })
})

await step('a transfer asks for the account with chips', async () => {
  await page.getByLabel('Message to KATY').fill(`moved ${MOVED} from BDO`)
  await page.getByRole('button', { name: 'Send' }).click()
  const draft = page.getByRole('article', { name: /^Needs a check:/ }).last()
  await draft.waitFor({ timeout: 60000 })
  await draft.getByRole('button', { name: 'GCash' }).click()
  await page.getByRole('article', { name: new RegExp(`^Saved:.*${MOVED}`) }).last().waitFor({ timeout: 15000 })
  await shot('3-transfer')
})

await step('undo the entries this run saved', async () => {
  const undo = page.getByRole('button', { name: 'Undo' })
  for (let n = await undo.count(); n > 0; n--) {
    await undo.first().click()
    await page.waitForFunction((left) => [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Undo').length < left, n, { timeout: 10000 })
  }
  if (await undo.count()) throw new Error('an Undo button is still showing')
})

await step('"Fill it in myself" opens the form', async () => {
  await page.getByRole('button', { name: 'Fill it in myself' }).click()
  await page.getByText('New entry').waitFor({ timeout: 10000 })
})

if (errors.length) await fail(`page errors: ${errors.join(' | ')}`)
console.log('e2e: all passed')
await browser.close()
