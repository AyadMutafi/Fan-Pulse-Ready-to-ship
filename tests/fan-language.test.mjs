import test from 'node:test'
import assert from 'node:assert/strict'
import rows from './fixtures/fan-language.json' with {type:'json'}
import { evaluate } from '../scripts/validate-fan-language.mjs'
import { visible } from '../scripts/check-fan-sources.mjs'

test('real-language fixture preserves sources and all eight languages',()=>{
  assert.deepEqual([...new Set(rows.map(r=>r.lang))].sort(),['ar','ca','en','es','fr','it','pt','ro'])
  assert.equal(new Set(rows.map(r=>r.excerpt)).size,rows.length)
  for(const r of rows){
    assert.equal(new URL(r.url).protocol,'https:')
    assert(['positive','negative','mixed'].includes(r.label))
  }
  for(const l of ['fr','es','pt']) assert(rows.filter(r=>r.lang===l).length>=6)
})
test('abstentions are neither mistakes nor correct classifications',()=>{
  const samples=['excellent','excellent','???'].map((excerpt,i)=>({lang:'fr',excerpt,label:i?'negative':'positive'}))
  assert.deepEqual(evaluate(samples).all,{total:3,correct:1,wrong:1,review:1})
  for(const hints of [true,false]) for(const r of Object.values(evaluate(rows,hints)))
    assert.equal(r.total,r.correct+r.wrong+r.review)
})
test('check strips scripts and decodes accented text',()=>{
  assert.equal(visible('<script>wrong</script> <p>tr&#232;s&nbsp;bon</p>'),'très bon')
})
