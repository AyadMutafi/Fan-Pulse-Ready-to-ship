// Optional browser QA after #35. Install playwright-core locally without saving
// dependencies. Run node scripts/check-weekly-board.mjs http://localhost:3000
// with CHROME_PATH pointing at Chromium. No fixture or vote data is written.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const origin = new URL(process.argv[2] ?? 'http://localhost:3000')
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: 960 },
      reducedMotion: 'reduce',
      colorScheme: width === 390 ? 'light' : 'dark',
    })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    let verified = 0
    await page.route('**/api/epl/totw?*', route => {
      const type = new URL(route.request().url()).searchParams.get('type')
      const players = 'GK RB CB CB LB CM CAM CM RW ST LW'.split(' ').map((position, order) => ({
        order, position, teamCode: 'ARS', playerName: 'Fixture Player ' + order,
        matchInfo: '', photoUrl: null, pulseScore: null, trend: 'stable',
        sentiment: order < verified ? 80 : null, method: 'player', playerPosts: 2,
        ratingScore: order < verified ? 80 : null,
        evidenceUrl: order < verified ? 'https://example.org/test' : undefined,
      }))
      return route.fulfill({ json: {
        hasMatchData: true, matchweek: 15,
        totw: { type, formation: '4-3-3', matchweek: 15, publishedAt: null, players },
      } })
    })
    await page.goto(new URL('/#totw', origin).href)
    const pitch = page.getByTestId('totw-pitch')
    for (const [index, count] of [0, 0, 5, 11].entries()) {
      verified = count
      const name = index % 2 ? 'Flops of the Week' : 'Team of the Week'
      if (index) await page.getByRole('button', { name, exact: true }).click()
      await pitch.getByText(name + ' · Matchweek 15', { exact: true }).waitFor()
      await pitch.getByText(count < 11 ? 'Provisional XI' : 'Crisis Radar', { exact: true }).waitFor()
      assert.equal(await pitch.getByRole('button').count(), 11)
      assert.equal(await pitch.locator('[role="img"]').count(), count)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      const player = pitch.getByRole('button').first()
      assert.equal(await player.evaluate(el => getComputedStyle(el).transitionDuration), '0s')
      await player.click()
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      if (process.env.CAPTURE_DIR) {
        await pitch.screenshot({ path: process.env.CAPTURE_DIR + '/xi-' + width + '-' + index + '.png' })
      }
    }
    assert.deepEqual(errors, [])
    await page.close()
    console.log('Passed', width)
  }
} finally {
  await browser.close()
}
