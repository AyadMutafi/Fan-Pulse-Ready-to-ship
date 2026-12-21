import assert from 'node:assert/strict'
import test from 'node:test'
import { ratingLevels, evaluatePlayer, ratingLevel } from '../src/lib/player-evaluation.ts'
import { pilotWeeks, rateLineup } from '../src/lib/pilot-assessments.ts'
import { seasonLeaders } from '../src/lib/epl-weekly-editions.ts'
import { boardMood } from '../src/lib/totw-view.ts'

const row = {playerPosts: 2, sentiment: 9000, matchRating: 7000, teamSentiment: 4000}
test('two posts switch from club fallback to the player blend', () => {
  for (const playerPosts of [0,1]) {
    assert.deepEqual(evaluatePlayer({...row,playerPosts}),{units:64000,method:'team'})
  }
  for (const playerPosts of [2,3,40]) {
    assert.deepEqual(evaluatePlayer({...row,playerPosts}),{units:84000,method:'player'})
  }
  assert.equal(evaluatePlayer({...row, sentiment:0}).units,21000)
  assert.equal(evaluatePlayer({...row, playerPosts:1,teamSentiment:0}).units,56000)
  for (const override of [{playerPosts:-1},{matchRating:null},{matchRating:10001},{sentiment:null},{playerPosts:1,teamSentiment:null}])
    assert.equal(evaluatePlayer({...row,...override}),null)
})
test('ten distinct bands include zero and ten and never round up early', () => {
  assert.equal(new Set(ratingLevels.map(r=>r.emoji)).size,10)
  ratingLevels.forEach((r,i)=>{
    assert.equal(ratingLevel(i*10),r)
    assert.equal(ratingLevel(i*10+9.999),r)
  })
  assert.equal(ratingLevel(100),ratingLevels[9])
  for(const bad of [null,NaN,-1,101,'90']) assert.equal(ratingLevel(bad),undefined)
})
test('match-specific FotMob remains available for standings only', () => {
  const weeks = pilotWeeks()
  const saka = {teamCode:'ARS',playerName:'Bukayo Saka'}
  const [rated] = rateLineup([saka],2,weeks)
  assert.equal(rated.ratingScore,95.2)
  assert.equal(boardMood(rated),undefined) // Performance URL is not a fan post
  assert.equal(seasonLeaders(weeks).find(r=>r.player.name===saka.playerName).ratingScore,95.2)
  assert.equal(rateLineup([saka],15,weeks)[0].ratingScore,undefined)
  assert.equal(rateLineup([{...saka,teamCode:'CHE'}],2,weeks)[0].ratingScore,undefined)
  const wirtz = {teamCode:'LIV', playerName:'Florian Wirtz'}
  assert.equal(rateLineup([wirtz],4,weeks)[0].ratingScore,undefined)
  const withVotes = pilotWeeks({votes:[{teamCode:'LIV',count:5,score:60}],myVotes:[]})
  const [fallback] = rateLineup([wirtz],4,withVotes)
  assert.equal(fallback.method,'team')
  assert.equal(fallback.ratingScore,71.2)
  assert.equal(boardMood(fallback),undefined) // Club votes cannot rate an individual on the XI
})
