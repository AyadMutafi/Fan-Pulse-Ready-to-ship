import test from 'node:test'
import assert from 'node:assert/strict'
import pages from './fixtures/football-800.json' with {type:'json'}
import {allowed,discover} from '../scripts/collect-football.mjs'
import {metrics,evaluate} from '../scripts/score-football.mjs'
import {predict} from '../scripts/football-model.mjs'

test('eight languages with 100 unique fingerprints each',()=>{
  const counts={}, seen=new Set()
  for(const {lang,url,items} of pages){
    assert(allowed(lang,new URL(url)))
    for(const [index,hash,label] of items){
      assert(Number.isInteger(index)&&index>=0)
      assert.match(hash,/^[a-f0-9]{64}$/)
      assert(['positive','negative','mixed','unclear'].includes(label))
      counts[lang]=(counts[lang]??0)+1
      seen.add(hash)
    }
  }
  assert.equal(seen.size,800)
  assert.deepEqual(Object.values(counts),Array(8).fill(100))
  assert.throws(()=>evaluate([]),/Incomplete/)
})
test('pagination rejects external links, login and credentials',()=>{
  const page=pages.find(p=>p.lang==='pt')
  const link=page.url.split('?')[0]+'?page=42'
  assert.deepEqual(discover(page,'<a href="?page=42"><a href="/login"><a href="https://evil.example/"><a href="'+link.replace('//','//u@')+'">'),[link])
})
test('misclassified unclear and deferred clear comments count against precision and recall',()=>{
  const m=metrics([['fr',0,'positive','positive'],['fr',1,'unclear','negative'],['fr',2,'negative','review']],t=>t)
  assert.deepEqual([m.coverage,m.precision,m.recall],[2/3,.5,.5])
  assert.equal(metrics([['fr',0,'unclear','review']],t=>t).precision,null)
})
test('candidate abstains on conflicting and unknown inputs',()=>{
  assert.equal(predict('magnifique','fr'),'positive')
  assert.equal(predict('magnifique horrible','fr'),'review')
  assert.equal(predict('magnifique','unknown'),'review')
  assert.equal(predict('não gostei','pt'),'review')
})
