// Run against a local production build: PORT=3000 node tests/mobile-ballot-browser.mjs
// Requires playwright-core with Chromium installed or CHROMIUM_PATH set.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const origin = 'http://127.0.0.1:' + Number(process.env.PORT || 3000)
const shots = process.env.MOBILE_QA_SHOTS
if (shots) await mkdir(shots, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const match = {
  id: 'test', fixtureId: 157, league: 'EPL', status: 'completed',
  homeTeam: { code: 'ARS', name: 'Arsenal' }, awayTeam: { code: 'MCI', name: 'Manchester City' },
  matchDate: new Date(Date.now() - 86400000).toISOString(), homeScore: 1, awayScore: 1,
}
const players = Array.from({ length: 22 }, (_, i) => ({
  id: i + 1, name: 'Test Player ' + i, minutes: 90, club: i % 2 ? 'ARS' : 'MCI',
}))

async function check(width, height, theme) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: true, hasTouch: true, colorScheme: theme, serviceWorkers: 'block',
  })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  await page.addInitScript(value => localStorage.setItem('theme', value), theme)
  // Intercept all data and writes. Never send test ballots to an application server.
  const votes = []
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return request.method() === 'GET' ? route.continue() : route.abort()
    let json = { matches: [match], fixtures: [], votes: [], myVotes: [], sagas: [] }
    if (url.pathname === '/api/epl/boards')
      json = { matchweek: 16, awaiting: true, policy: {}, hyped: [], trusted: [] }
    if (url.pathname === '/api/player-votes') {
      json = { fixture: 157, week: 16, open: true, players: url.searchParams.has('summary') ? [] : players }
      if (request.method() === 'POST') {
        json = request.postDataJSON()
        votes.push(json)
      }
    }
    return route.fulfill({ json })
  })
  const capture = async name => {
    if (shots) await page.screenshot({ path: `${shots}/${width}-${theme}-${name}.png`, animations: 'disabled' })
  }
  await page.goto(origin, { timeout: 30000 })
  await page.locator('html.' + theme).waitFor()
  const open = page.getByRole('button', { name: /Rate the players/ })
  await open.waitFor()
  await page.locator('a[href="#rate-results"]').tap()
  await page.waitForURL('**/#rate-results')
  // Allow the hashchange handler and native anchor scrolling to settle before
  // Playwright can automatically scroll the next button into view.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  const heading = await page.getByRole('heading', { name: 'Premier League results' }).boundingBox()
  const trigger = await open.boundingBox()
  assert(heading.y >= 0 && trigger.y + trigger.height <= height, 'Results shortcut missed its target')
  await capture('results')
  await open.tap()
  const dialog = page.getByRole('dialog')
  const ratings = dialog.locator('fieldset button')
  async function checkFit() {
    const bounds = await dialog.evaluate(el => [el.clientWidth, el.scrollWidth])
    assert.equal(bounds[1], bounds[0], 'The sheet itself scrolls sideways')
    assert.equal(await ratings.count(), 10)
    const visible = await ratings.evaluateAll(buttons => buttons.every(button => {
      const rect = button.getBoundingClientRect()
      return rect.width >= 44 && rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth
    }))
    assert(visible, 'One or more mood buttons are clipped or too narrow')
  }
  await ratings.first().waitFor()
  await checkFit()
  await dialog.getByRole('searchbox').fill('Player 1')
  await dialog.getByText('Test Player 1', { exact: true }).tap()
  await checkFit()
  await capture('ballot')
  const last = ratings.last()
  const mood = await last.getAttribute('title')
  await last.tap()
  await dialog.getByText('Saved · Test Player 1 · ' + mood).waitFor()
  assert.deepEqual(votes, [{ fixture: 157, player: 2, mood }])
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
  console.log('PASS', width, height, theme)
  await page.close()
}

try {
  for (const [width, height] of [[320, 640], [390, 844], [430, 932]])
    for (const theme of ['light', 'dark']) await check(width, height, theme)
} finally {
  await browser.close()
}
