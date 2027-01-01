// Run against a local FanPulse instance with CHROMIUM_PATH and FANPULSE_TEST_URL.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const site = new URL(process.env.FANPULSE_TEST_URL ?? 'http://localhost:3000')
assert.ok(['localhost', '127.0.0.1'].includes(site.hostname))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  for (const delay of [0, 750]) {
    const page = await browser.newPage({ viewport: { width: 360, height: 880 }, reducedMotion: 'reduce' })
    // Keep the local ranking and lineup endpoints. Isolate unrelated live feeds
    // so the same deep link can be replayed without third-party requests.
    await page.route('**/*', route => {
      const {origin, pathname} = new URL(route.request().url())
      if (origin !== site.origin || pathname === '/api/metrics') return route.fulfill({status:204})
      if (pathname.startsWith('/api/') && !['/api/epl/boards','/api/epl/totw'].includes(pathname))
        return route.fulfill({json:{votes:[],myVotes:[],fixtures:[],matches:[]}})
      return route.continue()
    })
    await page.route('**/api/transfers?*', async route => {
      await new Promise(resolve => setTimeout(resolve, delay))
      await route.fulfill({json:{sagas:[]}})
    })
    await page.addInitScript(() => {
      window.jumps = []
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput && entry.sources.some(source =>
            source.node?.closest?.('main > section'))) window.jumps.push(entry.value)
        }
      }).observe({type:'layout-shift', buffered:true})
    })
    const feed = page.waitForResponse(r => new URL(r.url()).pathname === '/api/transfers')
    await page.goto(new URL('/#sentiments', site).href, {waitUntil:'domcontentloaded'})
    await feed
    await page.locator('#global-pulse').getByText('Global Top 5',{exact:true}).waitFor()
    await page.getByText('Loading fan reactions…', {exact:true}).waitFor({state:'hidden'})
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const top = await page.locator('#sentiments').evaluate(el => el.getBoundingClientRect().top)
    assert.ok(top >= 50 && top <= 105, 'Sentiments below the header')
    assert.deepEqual(await page.evaluate(() => window.jumps), [])
    await page.locator('footer a[href="/contact"]').last().click()
    await page.waitForURL(new URL('/contact', site).href)
    await page.locator('a[href="mailto:fanpluse.founder@gmail.com"]').waitFor()
    await page.close()
    console.log('Mobile direct link and contact passed, transfer delay',delay)
  }
} finally { await browser.close() }
