// Run with Playwright against the deployed site or a local build.
// Only a disposable localhost instance can opt in to ballot writes.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const url = new URL(process.env.FANPULSE_TEST_URL ?? 'https://fan-pulse-ready-to-ship.onrender.com/')
const cast = process.env.FANPULSE_TEST_VOTE === '1'
if (cast) assert.ok(['localhost','127.0.0.1'].includes(url.hostname))
const names = ['Home','Transfers','Sentiments','TOTW','Fantasy']
const targets = ['home','transfers','sentiments','totw','fpl']
const votes = ['Backing','Mixed','Cooling']
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH})
try {
  for (const width of [360,1280]) {
    const page = await browser.newPage({viewport:{width,height:800}})
    const errors = []
    page.on('console', m => { if (m.type()==='error') errors.push(m.text()) })
    page.on('pageerror', e => errors.push(e.message))
    const receipts = []
    for (const warm of [false,true]) {
      const response = await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000})
      assert.equal(response.status(),200)
      assert.equal(response.headers()['cross-origin-opener-policy'],'same-origin')
      const nav = page.getByRole('navigation',{name:'Main navigation'}).getByRole('link')
      const polls = page.locator('#transfers article fieldset')
      await polls.nth(2).waitFor()
      assert.deepEqual(await nav.allTextContents(),names)
      for (const text of ['FANPULSE','EPL FAN MOOD'])
        assert.equal(await page.getByText(text,{exact:true}).count(),1)
      for (const [i,id] of targets.entries()) {
        const link = nav.nth(i)
        assert.equal(await link.getAttribute('href'),'#'+id)
        await link.click()
        await page.waitForFunction(id=>{
          const y=document.getElementById(id)?.getBoundingClientRect().top
          return y>=50 && y<=105 && document.querySelector('a[aria-current="location"]')?.hash==='#'+id
        },id)
        if(id==='sentiments')await page.locator('#sentiments #pulse-title').waitFor()
        if(id!=='transfers')continue
        for(let j=0;j<await polls.count();j++){
          const card=polls.nth(j)
          for(const label of votes)assert.equal(await card.getByRole('button',{name:new RegExp('^'+label)}).count(),1)
          if(!cast||j>=3)continue
          const button=card.getByRole('button',{name:new RegExp('^'+votes[j])})
          if(!warm){
            const saved=page.waitForResponse(r=>r.url()===new URL('/api/reactions',url).href && r.request().method()==='POST')
            await button.click()
            const result=await saved
            assert.equal(result.status(),200)
            const {total}=await result.json()
            assert.ok(total>0)
            receipts.push(total)
          }
          await card.getByText(new RegExp('Saved · '+receipts[j]+' votes?')).waitFor()
          assert.equal(await button.getAttribute('aria-pressed'),'true')
        }
      }
      assert.deepEqual(errors,[])
      console.log(width,warm?'warm':'cold','pass')
    }
    await page.close()
  }
} finally { await browser.close() }
