// Text-only worker. No reference labels or reviewer predictions.
import fs from 'node:fs'
import path from 'node:path'
import {env,pipeline} from '@huggingface/transformers'
import {verify} from './weights.mjs'
import {contextual} from './context.mjs'
import {predict} from '../football-model.mjs'
env.allowRemoteModels=false
const dir=path.resolve(process.argv[2])
await verify(dir)
const pipe=await pipeline('text-classification',dir,{dtype:'q8',session_options:{intraOpNumThreads:2}})
const out={}
for(const row of JSON.parse(fs.readFileSync(0,'utf8'))){
 if(row.length!==3)throw Error('Expected language, digest, text')
 const [lang,h,t]=row
 const scores=await pipe(t,{top_k:3})
 out[h]={lex:predict(t,lang),base:contextual(t,lang,scores),scores:Object.fromEntries(scores.map(s=>[s.label,s.score]))}
}
console.log(JSON.stringify(out))
