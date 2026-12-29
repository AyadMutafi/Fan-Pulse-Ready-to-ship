// Stream locally reconstructed fan-corpus.py rows. Aggregate only, no post output.
import {readFileSync} from 'node:fs'
import {suggest} from './football-review.mjs'
import {classify} from './local-sentiment.mjs'
import {predict} from './football-model.mjs'
import fixture from '../tests/fixtures/football-800.json' with {type:'json'}

const rows=JSON.parse(readFileSync(0,'utf8'))
const reference=new Map(fixture.flatMap(p=>p.items.map(([,hash,label])=>[hash,[p.lang,label]])))
const seen=new Set()
const groups={}
for(const [lang,hash,label,text] of rows){
  const expected=reference.get(hash)
  if(!expected||expected[0]!==lang||expected[1]!==label||seen.has(hash)||typeof text!=='string')
    throw Error('Unknown or repeated fixture')
  seen.add(hash)
  const g=groups[lang]??={n:0,oldCalls:0,oldCorrect:0,newCalls:0,newCorrect:0}
  g.n++
  const old=classify(text,[lang])
  const current=suggest(text,lang)
  if(old!=='review'&&old===predict(text,lang)){
    g.oldCalls++
    if(old===label)g.oldCorrect++
  }
  if(current!=='review'){
    g.newCalls++
    if(current===label)g.newCorrect++
  }
}
console.table(groups)
