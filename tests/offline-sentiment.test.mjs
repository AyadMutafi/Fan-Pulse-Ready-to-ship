import test from 'node:test'
import assert from 'node:assert/strict'
import {contextual,plain} from '../scripts/football-ml/context.mjs'
import {verify} from '../scripts/football-ml/weights.mjs'
import original from './fixtures/football-800.json' with {type:'json'}
import extra from './fixtures/football-48.json' with {type:'json'}
const uncertain=[{label:'neutral',score:.9},{label:'positive',score:.1}]
const sure=[{label:'positive',score:.91},{label:'negative',score:.08}]
test('context handles football cues in eight languages',()=>{
 for(const [l,t] of Object.entries({fr:'quel arrêt',pt:'golaço',en:'great finish',es:'paradón',ar:'تصدي رائع',it:'che parata',ro:'ce gol',ca:'golàs'})){
   assert.equal(contextual(t,l,uncertain),'positive')
   assert.equal(contextual(t+'?',l,sure),'review')
 }
 assert.equal(contextual('not world class','en',sure),'review')
 assert.equal(contextual('what a save but awful pass','en',uncertain),'mixed')
 assert.equal(contextual(' حارس فاشل','ar',sure),'review')
 assert.equal(contextual('match raté','fr',uncertain),'negative')
 assert.equal(plain(uncertain),'review')
})
test('validation sets are disjoint and language-balanced',()=>{
 const seen=new Set(original.flatMap(p=>p.items.map(i=>i[1])))
 const counts={}
 for(const {lang,items} of extra)for(const [,hash] of items){
   assert(!seen.has(hash))
   seen.add(hash)
   counts[lang]=(counts[lang]??0)+1
 }
 assert.equal(seen.size,848)
 assert.deepEqual(Object.values(counts),Array(8).fill(6))
})
test('missing weights fail locally',async()=>{
 await assert.rejects(verify('missing-directory-for-test'),/Missing local/)
})
