// Private queue only. Nothing in this module writes a ballot or a ranking.
import {resolve} from 'node:path'
import {verify} from './weights.mjs'
import {plain} from './context.mjs'
import {suggest} from '../football-review.mjs'

let model
export async function localModel(dir){
  const root=resolve(dir)
  if(!model){
    await verify(root)
    const {env,pipeline}=await import('@huggingface/transformers')
    env.allowRemoteModels=false
    env.useFSCache=false
    model=await pipeline('text-classification',root,{dtype:'q8',session_options:{intraOpNumThreads:2}})
  }
  return model
}

export async function reviewPost(text,lang,infer){
  const original=suggest(text,lang)
  const clean=text.normalize('NFKC').replace(/[#@]\s*[\p{L}\p{N}_]+/gu,' ').replace(/\s+/g,' ').trim()
  if(!clean||text.length>320||/https?:|\/s\b|[?¿؟🙄🤡😂🤣🙃]/iu.test(text))
    return {suggestion:'review',reason:'context'}
  const scores=(await infer(clean,{top_k:3})).sort((a,b)=>b.score-a.score)
  const polarity=plain(scores)
  if(!['positive','negative'].includes(polarity)) return {suggestion:original,reason:'uncertain'}
  // Only short text with an explicit compatible cue can become a suggestion.
  // A strong sentence-level signal alone just prioritises human review.
  const cue=suggest(clean,lang,true)
  if(cue===polarity) return {suggestion:polarity,reason:'agreement'}
  return {suggestion:'review',reason:cue==='review'?'check target':'conflict'}
}
