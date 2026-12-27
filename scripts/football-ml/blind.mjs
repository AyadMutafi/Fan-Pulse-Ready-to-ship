import fs from 'node:fs'
import path from 'node:path'
import {env,pipeline} from '@huggingface/transformers'
import {verify} from './weights.mjs'
env.allowRemoteModels=false
const dir=path.resolve(process.argv[2])
await verify(dir,false,true)
const pipe=await pipeline('text-classification',dir,{dtype:'q8',session_options:{intraOpNumThreads:2}})
const out={}
for(const row of JSON.parse(fs.readFileSync(0,'utf8'))){
  if(row.length!==2)throw Error('Expected only digest and text')
  const [hash,text]=row
  const scores=await pipe(text,{top_k:5})
  const prob=n=>scores.filter(s=>n.includes(parseInt(s.label))).reduce((a,b)=>a+b.score,0)
  out[hash]=prob([4,5])>=0.7?'positive':prob([1,2])>=0.7?'negative':'review'
}
console.log(JSON.stringify(out))
