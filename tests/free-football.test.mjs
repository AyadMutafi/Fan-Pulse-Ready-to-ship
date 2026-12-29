import {test} from 'node:test'
import assert from 'node:assert/strict'
import {suggest} from '../scripts/football-review.mjs'
import {empty,cycle} from '../scripts/free-round.mjs'

for(const [lang,good,bad,uncertain] of [
  ['en','What a save','missed a sitter','What a save 🙄'],
  ['fr','Quel arrêt','match raté',"loin d’être mauvais"],
  ['es','qué gol','falló el penalti','no fue un golazo'],
  ['pt','joga muito','falhou o penalti','não joga muito'],
  ['ar','نجم المباراة','أهدر فرصة','ليس نجم المباراة'],
  ['ca','quina parada','mal partit','quin gol?'],
  ['ro','ce paradă','a jucat prost','nu a jucat prost'],
  ['it','che parata','ha giocato male','non ha giocato male']
]) test(lang+' football cues, polarity and abstention',()=>{
  assert.equal(suggest(good,lang),'positive')
  assert.equal(suggest(bad,lang),'negative')
  assert.equal(suggest(uncertain,lang),'review')
})
test('uncertain context cannot force a direction',()=>{
  for(const msg of ['what a save /s','what a save 👎','terrible but excellent','great goal absolute howler','🔥','what a save https://example.com'])
    assert.equal(suggest(msg,'en'),'review')
  assert.equal(suggest('what a save','unknown'),'review')
})
test('bounded older pages and direct replies still need explicit names, public access and deduplication',async()=>{
  const time='2026-08-21T19:00:00Z'
  const game={id:1,event:1,team_h:1,team_a:2,started:true,kickoff_time:time}
  const boot={teams:[{id:1,short_name:'ARS'},{id:2,short_name:'CHE'}],
    elements:[{team:1,id:1,first_name:'Bukayo',second_name:'Saka',web_name:'Saka',element_type:3}]}
  const post=i=>({id:String(i),visibility:'public',content:'Saka excellent '+i,language:'en',
    account:{acct:'author'+i},url:'https://mastodon.social/@a/'+i,created_at:'2026-08-21T19:01:00Z'})
  const batch=[{...post(42),replies_count:3},...Array(39).fill(post(41))]
  const load=async url=>{
    if(url.includes('premierleague'))return {elements:[{id:1,explain:[{fixture:1,stats:[{identifier:'minutes',value:1}]}]}]}
    if(url.endsWith('/context'))return {descendants:[
      {...post(43),in_reply_to_id:'42'}, {...post(44),in_reply_to_id:'42',content:'amazing'},
      {...post(45),in_reply_to_id:'42',visibility:'private'}, {...post(46),in_reply_to_id:'43'}]}
    return url.endsWith('max_id=41')?[post(40)]:batch
  }
  const s=await cycle(boot,[game],empty(2026,1),['Mastodon'],load,Date.parse(time)+120000)
  assert.equal(s.sources.Mastodon.threads,1)
  assert.equal(s.sources.Mastodon.extraPages,8)
  assert.deepEqual(s.items.map(x=>x.url.split('/').pop()).sort(),['40','41','42','43'])
  assert.equal(s.reviewOnly,true)
})

import {reviewPost} from '../scripts/football-ml/match-review.mjs'
test('local model needs a matching cue and cannot assign sentiment from a bare name',async()=>{
  const infer=async()=>[{label:'positive',score:.91},{label:'neutral',score:.06},{label:'negative',score:.03}]
  assert.equal((await reviewPost('Delighted to see him back','en',infer)).suggestion,'positive')
  for(const t of ['Saka','Saka awful','Saka brilliant?','Saka not brilliant','Saka amazing https://example.org'])
    assert.equal((await reviewPost(t,'en',infer)).suggestion,'review')
})
