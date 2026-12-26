import {classify} from './local-sentiment.mjs'
import rows from '../tests/fixtures/fan-language.json' with {type:'json'}

export function evaluate(samples, hints=true) {
  const results={}
  for(const {lang,excerpt,label} of samples) {
    const prediction=classify(excerpt,hints?[lang]:[])
    for(const group of [lang,'all']) {
      const r=results[group]??={total:0,correct:0,wrong:0,review:0}
      r.total++
      if(prediction==='review') r.review++
      else if(prediction===label) r.correct++
      else r.wrong++
    }
  }
  return results
}
if(import.meta.main) {
  for(const hints of [true,false]) {
    console.log(hints?'Known language':'No language hint')
    console.table(evaluate(rows,hints))
    console.log('Player excerpts only',evaluate(rows.filter(r=>!r.scope),hints).all)
  }
}
