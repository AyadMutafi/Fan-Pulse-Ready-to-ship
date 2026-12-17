/* Run only against a disposable DB and bun dev; see docs/evidence/totw-ui-v2/README.md. */
import { chromium as playwright } from 'playwright'
import { PrismaClient } from '@prisma/client'
import assert from 'node:assert/strict'
import fs from 'node:fs'

async function main() {
  const url = process.env.TOTW_QA_DATABASE_URL
  assert(url?.startsWith('file:') && url.endsWith('totw-v2-qa.db'), 'A disposable totw-v2-qa.db is required')
  const db = new PrismaClient({ datasources: { db: { url } } })
  // Startup sync can populate LeaguePlayer. Remove these in this disposable
  // database so completed MW35 has no eligible players; published MW32 remains.
  await db.leaguePlayer.deleteMany()
  const options = { headless: true }
  if (process.env.CHROMIUM_MODULE) {
    const { default: chromium } = await import(process.env.CHROMIUM_MODULE)
    options.executablePath = await chromium.executablePath()
    options.args = chromium.args
  }
  const browser = await playwright.launch(options)
  const evidence = process.env.TOTW_QA_EVIDENCE_DIR ?? 'docs/evidence/totw-ui-v2'
  fs.mkdirSync(evidence, { recursive: true })
  const checks = []
  const errors = []
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } })
    page.on('pageerror', error => errors.push(error.message))
    const root = 'http://127.0.0.1:3000'
    const read = async query => (await page.request.get(`${root}/api/epl/totw?${query}`)).json()
    const latest = await read('latest=1')
    assert.equal(latest.matchweek, 32)
    assert.equal(latest.hasMatchData, true)
    assert.equal(latest.totw.players.length, 11)
    assert.equal(latest.totw.players[0].matchInfo, '0–0 D vs NFO · 2–1 W vs ARS')
    assert.equal(latest.totw.players[1].matchInfo, '')
    assert(latest.totw.players.every(player => player.sentiment === null && player.pulseScore === null))
    const fpl = await db.fPLPlayer.create({ data: { fplId: 123456, teamCode: 'ARS', teamFplId: 1, position: 'FWD', goals: 4, assists: 2 } })
    await db.leaguePlayer.create({ data: { name: 'QA Generated Forward', teamCode: 'ARS', position: 'FWD', fplId: fpl.fplId } })
    const generated = await read('matchweek=35')
    assert.equal(generated.totw.players[0].matchInfo, '1–0 W vs CHE')
    assert(generated.totw.players.every(player => player.sentiment === null && player.pulseScore === null))
    await db.leaguePlayer.deleteMany()
    await db.fPLPlayer.delete({ where: { fplId: fpl.fplId } })
    checks.push('Generated and previously published XI expose only club results and withhold unaudited scores; both double-gameweek results survive')

    const manual = await read('matchweek=34')
    assert.equal(manual.matchweek, 34)
    assert.equal(manual.hasMatchData, false)
    await db.teamOfTheWeek.update({ where: { id: 'qa-totw' }, data: { matchweek: 37 } })
    assert.equal((await read('latest=1')).matchweek, 37)
    await db.teamOfTheWeek.update({ where: { id: 'qa-totw' }, data: { matchweek: 32 } })
    checks.push('API latest skips empty completed weeks, includes later published weeks; explicit empty week unchanged')
    fs.writeFileSync(`${evidence}/api-fixture.json`, JSON.stringify(latest, null, 2) + '\n')

    const hydrated = page.waitForResponse(response => response.url().includes('/api/stories'))
    await page.goto(root, { waitUntil: 'domcontentloaded' })
    await hydrated
    await page.locator('a[href="#totw"]:visible').click()
    await page.getByRole('heading', { name: 'Best XI — Matchweek 32' }).waitFor()
    const pitch = page.getByTestId('totw-pitch')
    const ranking = page.getByTestId('totw-ranking')
    assert((await pitch.boundingBox()).y < (await ranking.boundingBox()).y)
    assert(!/tournament/i.test(await page.getByRole('region', { name: 'Team of the Week' }).innerText()))
    await page.screenshot({ path: `${evidence}/desktop.png`, fullPage: true })
    checks.push('Desktop latest MW32, pitch before ranked list, required terminology')

    const player = page.getByRole('button', { name: 'View pulse breakdown for QA Keeper', exact: true })
    await player.focus(); await page.keyboard.press('Enter')
    const detail = page.getByRole('dialog', { name: 'QA Keeper' })
    await detail.getByText(/This player has no verified fan rating for Matchweek/).waitFor()
    await detail.getByText('0–0 D vs NFO', { exact: true }).waitFor()
    await detail.getByText('2–1 W vs ARS', { exact: true }).waitFor()
    assert(!/4 goals/.test(await ranking.innerText()))
    await page.screenshot({ path: `${evidence}/pulse-empty.png` })
    await page.keyboard.press('Escape')
    assert.equal(await page.getByRole('dialog').count(), 0)
    await player.and(page.locator(':focus')).waitFor()
    await page.keyboard.press('Space')
    await page.getByRole('dialog').waitFor()
    await page.keyboard.press('Escape')
    checks.push('Enter and Space open; Escape closes and returns focus; clear evidence state and both club results')

    await page.getByRole('button', { name: 'View QA Keeper details', exact: true }).click()
    await detail.getByRole('button', { name: 'Share this XI' }).click()
    await page.getByText('Your card is ready.', { exact: true }).waitFor()
    const preview = page.getByRole('img', { name: /Fan Pulse Best XI card for Matchweek 32.*Matchweek lineup · No fan ratings/ })
    assert(await preview.evaluate(image => image.complete && image.naturalWidth === 1080 && image.naturalHeight === 1350))
    const downloadEvent = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download PNG' }).click()
    const download = await downloadEvent
    await download.saveAs(`${evidence}/share-card.png`)
    const bytes = fs.readFileSync(`${evidence}/share-card.png`)
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG')
    await page.evaluate(() => {
      window.__totwShares = []
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
      Object.defineProperty(navigator, 'share', { configurable: true, value: async payload => window.__totwShares.push({ title: payload.title, text: payload.text, type: payload.files[0].type, size: payload.files[0].size }) })
    })
    await page.getByRole('button', { name: 'Share card', exact: true }).click()
    const shares = await page.evaluate(() => window.__totwShares)
    assert.equal(shares[0].type, 'image/png'); assert(shares[0].size > 10000)
    assert(shares[0].text.includes('QA Keeper'))
    assert(shares[0].text.includes('Matchweek lineup · No fan ratings'))
    assert(shares[0].text.includes('0–0 D vs NFO · 2–1 W vs ARS'))
    assert(!/50%|4 goals/.test(shares[0].text))
    await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false }))
    const fallback = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Share card', exact: true }).click()
    await fallback
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.__copied = text } } }))
    await page.getByRole('button', { name: 'Copy text' }).click()
    assert((await page.evaluate(() => window.__copied)).includes('Best XI — Matchweek 32'))
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'View QA Keeper details', exact: true }).and(page.locator(':focus')).waitFor()
    checks.push('Player to share flow restores focus; 1080×1350 PNG, Web Share payload, download and copy (browser APIs stubbed)')

    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByText('No XI available for Matchweek 33 yet.').waitFor()
    assert.equal(await page.getByTestId('totw-pitch').count(), 0)
    await page.getByRole('button', { name: 'Prev', exact: true }).click()
    await page.getByRole('heading', { name: 'Best XI — Matchweek 32' }).waitFor()
    await page.getByRole('button', { name: 'Flops of the Week', exact: false }).click()
    await page.getByRole('heading', { name: 'Worst XI — Matchweek 32' }).waitFor()
    assert((await pitch.getAttribute('class')).includes('border-red-500'))
    await page.screenshot({ path: `${evidence}/flops.png`, fullPage: true })
    await page.getByRole('button', { name: 'Team of the Week', exact: true }).click()
    await page.getByRole('heading', { name: 'Best XI — Matchweek 32' }).waitFor()
    checks.push('Manual empty week stays empty; Flops uses same selected week and red glow')

    await page.setViewportSize({ width: 320, height: 900 })
    await page.evaluate(() => window.scrollTo(0, 0))
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }))
    assert.equal(dimensions.scroll, dimensions.width)
    const buttons = pitch.getByRole('button')
    assert.equal(await buttons.count(), 11)
    for (const button of await buttons.all()) {
      const box = await button.boundingBox()
      assert(box.width >= 72 && box.height >= 44)
      const avatar = await button.locator('span').first().boundingBox()
      assert(avatar.width >= 48 && avatar.height >= 48)
    }
    await page.screenshot({ path: `${evidence}/mobile-320.png`, fullPage: true })
    await player.click()
    await detail.waitFor()
    const sheet = await detail.boundingBox()
    assert.equal(sheet.width, 320)
    assert(Math.abs(sheet.y + sheet.height - 900) <= 1)
    await page.screenshot({ path: `${evidence}/mobile-player.png` })
    await detail.getByRole('button', { name: 'Share this XI' }).click()
    await page.getByText('Your card is ready.', { exact: true }).waitFor()
    await page.getByRole('dialog').getByText('Matchweek lineup · No fan ratings', { exact: true }).waitFor()
    await page.screenshot({ path: `${evidence}/mobile-share.png` })
    await page.keyboard.press('Escape')
    checks.push('320px: no horizontal overflow, 11 player buttons ≥72×44, avatars ≥48px, tap opens bottom sheet and share preview')
    assert.deepEqual(errors, [])
    fs.writeFileSync(`${evidence}/verification.json`, JSON.stringify({ checkedAt: new Date().toISOString(), browser: await browser.version(), fixture: 'Synthetic QA players in disposable SQLite DB; not live match evidence', checks, pageErrors: errors, mobile: dimensions }, null, 2) + '\n')
    console.log(JSON.stringify({ checks, pageErrors: errors, mobile: dimensions }, null, 2))
  } finally { await browser.close(); await db.$disconnect() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
