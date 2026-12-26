import fs from 'node:fs'
import { classify } from './local-sentiment.mjs'
import { predict } from './football-model.mjs'
import pages from '../tests/fixtures/football-800.json' with {type:'json'}
export function metrics(rows,fn){
  let answered=0, correct=0, clear=0
  const confusion={}
  for(const [lang,,label,text] of rows){
    const guess=fn(text,lang)
    clear+=Number(label!=='unclear')
    answered+=Number(guess!=='review')
    correct+=Number(guess===label && guess!=='review')
    const cell=label+'->'+guess
    confusion[cell]=(confusion[cell]??0)+1
  }
  return {n:rows.length,clear,answered,correct,coverage:answered/rows.length,
    precision:answered?correct/answered:null,recall:clear?correct/clear:null,confusion}
}
export function evaluate(rows){
  const expected=new Map(pages.flatMap(p=>p.items.map(([,hash,label])=>[hash,p.lang+label])))
  for(const [lang,hash,label,text] of rows){
    if(!text||expected.get(hash)!==lang+label) throw Error('Unknown or repeated sample')
    expected.delete(hash)
  }
  if(expected.size)throw Error('Incomplete sample')
  return Object.fromEntries('fr es pt en it ca ar ro'.split(' ').map(lang=>{
    const sample=rows.filter(r=>r[0]===lang)
    if(sample.length<100) throw Error('Insufficient sample')
    return [lang,{baseline:metrics(sample,(t,l)=>classify(t,[l])),candidate:metrics(sample,predict)}]
  }))
}
if(import.meta.main) console.log(JSON.stringify(evaluate(JSON.parse(fs.readFileSync(0,'utf8'))),null,2))
