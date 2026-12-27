import fs from 'node:fs'
import path from 'node:path'
import {env,pipeline} from '@huggingface/transformers'
import {verify} from './weights.mjs'
import {plain,contextual} from './context.mjs'
import {metrics} from '../score-football.mjs'
import {predict} from '../football-model.mjs'
env.allowRemoteModels=false
const dir=path.resolve(process.argv[2])
await verify(dir)
const pipe=await pipeline('text-classification',dir,{dtype:'q8',session_options:{intraOpNumThreads:2}})
const rows=JSON.parse(fs.readFileSync(0,'utf8'))
const languages='fr es pt en ar it ca ro'.split(' ')
if(new Set(rows.map(r=>r[1])).size!==rows.length||!rows.length)throw Error('Duplicate or empty')
for(const [l,h,label,t] of rows){
 if(!languages.includes(l)||!/^[0-9a-f]{64}$/.test(h)||!['positive','negative','mixed','unclear'].includes(label)||!t)throw Error('Invalid input')
}
const independent=JSON.parse(fs.readFileSync(process.argv[4],'utf8'))
const results={}
for(const l of languages){
 const sample=rows.filter(r=>r[0]===l)
 if(sample.length!==Number(process.argv[3]))throw Error('Wrong sample size '+l)
 const scores=new Map()
 for(const [,,,text] of sample){
   const out=await pipe(text,{top_k:3})
   scores.set(text,out)
 }
 const agreement={bothAnswered:0,same:0}
 for(const [,hash,,t] of sample){
   const alt=independent[hash]
   if(!['positive','negative','review'].includes(alt))throw Error('Missing independent output')
   const ours=contextual(t,l,scores.get(t))
   if(ours!=='review'&&alt!=='review'){
     agreement.bothAnswered++
     agreement.same+=Number(alt===ours)
   }
 }
 results[l]={
   agreement,
   previous:metrics(sample,predict),
   pretrained:metrics(sample,t=>plain(scores.get(t))),
   football:metrics(sample,t=>contextual(t,l,scores.get(t)))
 }
}
console.log(JSON.stringify(results,null,2))
