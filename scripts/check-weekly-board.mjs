// Optional read-only QA. Run with playwright-core and CHROME_PATH on a local build.
// No fixture fabrication. Select the latest complete XI when this week lacks evidence.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const origin = new URL(process.argv[2] ?? 'http://localhost:3000')
const browser = await chromium.launch({ executablePath:process.env.CHROME_PATH })
try {
  for (const width of [360,1280]) {
    const page = await browser.newPage({
      viewport:{width,height:900}, reducedMotion:'reduce',
      colorScheme:width===360?'light':'dark',
    })
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(new URL('/#totw',origin).href)
    const board=page.locator('section[aria-labelledby="xi-title"]')
    const pitch=board.getByTestId('totw-pitch')
    for (const name of ['Elite XI','Crisis XI']) {
      await board.getByRole('button',{name,exact:true}).click()
      const latest=board.getByRole('button',{name:/Latest XI/})
      await latest.waitFor()
      if (await latest.getAttribute('aria-pressed')!=='true') await latest.click()
      await pitch.waitFor()
      await page.waitForFunction(label=>document.querySelector('[data-testid="totw-pitch"]')
        ?.getAttribute('aria-label')?.includes(label),name)
      const buttons=pitch.getByRole('button')
      assert.equal(await buttons.count(),11)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      const player=buttons.first()
      await player.hover()
      assert.deepEqual(await player.evaluate(el=>[getComputedStyle(el).transitionDuration,
        getComputedStyle(el).transform]),['0s','none'])
      await player.click()
      const dialog=page.getByRole('dialog')
      await dialog.waitFor()
      assert.equal(await dialog.locator('number-flow-react').count(),0)
      await page.keyboard.press('Escape')
      await dialog.waitFor({state:'hidden'})
      await player.evaluate(el=>{if(document.activeElement!==el) throw Error('Focus not restored')})
    }
    assert.deepEqual(errors,[])
    await page.close()
    console.log('Weekly boards passed',width)
  }
} finally {
  await browser.close()
}
