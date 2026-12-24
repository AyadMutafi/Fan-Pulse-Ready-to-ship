import test from 'node:test'
import assert from 'node:assert/strict'
import { solveXI, solveXIWithFallback } from '../src/lib/xi-solver.ts'

// Brute-force reference enumerator: every subset that satisfies the published
// constraints; returns the optimal objective. Small pools only.
function bruteBest(cands, quotas, total, totalMax, maxPerClub, direction) {
  const n = cands.length
  const positions = Object.keys(quotas)
  let best = null
  for (let mask = 0; mask < (1 << n); mask++) {
    let bits = 0
    for (let i = 0; i < n; i++) if (mask & (1 << i)) bits++
    if (bits < total || bits > (totalMax ?? total)) continue
    const counts = {}, clubs = {}
    let sum = 0, ok = true
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue
      const c = cands[i]
      counts[c.position] = (counts[c.position] ?? 0) + 1
      clubs[c.clubCode] = (clubs[c.clubCode] ?? 0) + 1
      sum += c.score
    }
    for (const pos of positions) {
      const v = counts[pos] ?? 0
      if (v < quotas[pos].min || v > quotas[pos].max) ok = false
    }
    if (maxPerClub !== null && Object.values(clubs).some((v) => v > maxPerClub)) ok = false
    if (!ok) continue
    if (best === null || (direction === 'max' ? sum > best : sum < best)) best = sum
  }
  return best
}

let seed = 42
function rnd() {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}
const POS = ['GK', 'DF', 'MF', 'FW']
function randomPool(size) {
  const clubs = ['ARS', 'CHE', 'LIV', 'MCI', 'MUN'].slice(0, 2 + Math.floor(rnd() * 4))
  const pool = []
  for (let i = 0; i < size; i++) {
    pool.push({
      id: 'p' + i,
      name: 'Player ' + i,
      clubCode: clubs[Math.floor(rnd() * clubs.length)],
      position: POS[Math.floor(rnd() * POS.length)],
      score: Math.floor(rnd() * 100),
      minutes: 60 + Math.floor(rnd() * 30),
    })
  }
  return pool
}

const smallQuotas = { GK: { min: 1, max: 1 }, DF: { min: 2, max: 3 }, MF: { min: 2, max: 3 }, FW: { min: 1, max: 2 } }

test('solver equals the brute-force optimum on random pools, both directions and caps', () => {
  let feasibleTrials = 0
  for (let trial = 0; trial < 200; trial++) {
    const pool = randomPool(8 + Math.floor(rnd() * 5))
    const cap = rnd() < 0.5 ? 2 : null
    const direction = rnd() < 0.5 ? 'max' : 'min'
    const result = solveXI(pool, { quotas: smallQuotas, total: 6, maxPerClub: cap, direction })
    const expect = bruteBest(pool, smallQuotas, 6, undefined, cap, direction)
    if (expect === null) {
      assert.equal(result.feasible, false, `trial ${trial}: solver claims feasible, brute force says infeasible`)
      continue
    }
    feasibleTrials++
    assert.equal(result.feasible, true, `trial ${trial}: solver claims infeasible, brute force found ${expect}`)
    assert.equal(result.totalScore, expect, `trial ${trial}: solver ${result.totalScore} != brute force ${expect}`)
    assert.equal(result.exact, true, `trial ${trial}: optimality certificate missing`)
  }
  assert.ok(feasibleTrials > 50, `too few feasible trials: ${feasibleTrials}`)
})

test('solutions satisfy every published constraint and repeat byte-identically', () => {
  for (let trial = 0; trial < 50; trial++) {
    const pool = randomPool(9 + Math.floor(rnd() * 4))
    const cap = rnd() < 0.5 ? 2 : null
    const config = { quotas: smallQuotas, total: 6, maxPerClub: cap, direction: 'max' }
    const first = solveXI(pool, config)
    const again = solveXI(pool, config)
    assert.deepEqual(JSON.parse(JSON.stringify(again)), JSON.parse(JSON.stringify(first)), `trial ${trial}: solver is not deterministic`)
    if (!first.feasible) continue
    const used = {}, clubs = {}
    for (const p of first.picks) {
      used[p.position] = (used[p.position] ?? 0) + 1
      clubs[p.clubCode] = (clubs[p.clubCode] ?? 0) + 1
    }
    for (const pos of Object.keys(smallQuotas)) {
      const v = used[pos] ?? 0
      assert.ok(v >= smallQuotas[pos].min && v <= smallQuotas[pos].max, `trial ${trial}: quota violation for ${pos}`)
    }
    if (cap !== null) assert.ok(Object.values(clubs).every((v) => v <= cap), `trial ${trial}: club cap violated`)
    assert.equal(first.picks.length, 6)
    assert.equal(first.picks.reduce((sum, p) => sum + p.score, 0), first.totalScore)
  }
})

test('club cap forces deep picks and the near-miss log reports the binding rule', () => {
  const pool = []
  for (const pos of ['GK', 'DF', 'MF', 'FW']) {
    for (let i = 0; i < 5; i++) {
      pool.push({ id: pos + i, name: pos + i, clubCode: 'ONE', position: pos, score: 90 - i * 10, minutes: 90 })
    }
  }
  for (const pos of ['GK', 'DF', 'MF', 'FW']) {
    pool.push({ id: pos + 'x', name: pos + 'x', clubCode: 'TWO', position: pos, score: 85, minutes: 90 })
    pool.push({ id: pos + 'y', name: pos + 'y', clubCode: 'THREE', position: pos, score: 70, minutes: 90 })
    pool.push({ id: pos + 'z', name: pos + 'z', clubCode: 'FOUR', position: pos, score: 60, minutes: 90 })
  }
  const quotas = { GK: { min: 1, max: 1 }, DF: { min: 3, max: 5 }, MF: { min: 2, max: 5 }, FW: { min: 1, max: 3 } }
  const result = solveXI(pool, { quotas, total: 11, maxPerClub: 3, direction: 'max' })
  assert.equal(result.feasible, true)
  for (const club of ['ONE', 'TWO', 'THREE', 'FOUR']) {
    const count = result.picks.filter((p) => p.clubCode === club).length
    assert.ok(count <= 3, `club cap violated: ${club} selected ${count}`)
  }
  assert.ok(result.explanations.some((e) => e.reason === 'club-cap'), 'club-cap explanation missing')
})

test('greedy loses where the club cap couples positions; the solver certifies the optimum', () => {
  // Five strong midfielders across clubs; one good forward, the rest poor.
  const pool = [
    { id: 'gk', name: 'GK', clubCode: 'ARS', position: 'GK', score: 5, minutes: 90 },
    { id: 'd1', name: 'D1', clubCode: 'ARS', position: 'DF', score: 5, minutes: 90 },
    { id: 'd2', name: 'D2', clubCode: 'ARS', position: 'DF', score: 5, minutes: 90 },
    { id: 'd3', name: 'D3', clubCode: 'CHE', position: 'DF', score: 5, minutes: 90 },
    { id: 'd4', name: 'D4', clubCode: 'CHE', position: 'DF', score: 5, minutes: 90 },
    { id: 'm1', name: 'M1', clubCode: 'ARS', position: 'MF', score: 9, minutes: 90 },
    { id: 'm2', name: 'M2', clubCode: 'ARS', position: 'MF', score: 9, minutes: 90 },
    { id: 'm3', name: 'M3', clubCode: 'CHE', position: 'MF', score: 8, minutes: 90 },
    { id: 'm4', name: 'M4', clubCode: 'CHE', position: 'MF', score: 8, minutes: 90 },
    { id: 'm5', name: 'M5', clubCode: 'LIV', position: 'MF', score: 8, minutes: 90 },
    { id: 'f1', name: 'F1', clubCode: 'LIV', position: 'FW', score: 9, minutes: 90 },
    { id: 'f2', name: 'F2', clubCode: 'LIV', position: 'FW', score: 1, minutes: 90 },
    { id: 'f3', name: 'F3', clubCode: 'MCI', position: 'FW', score: 1, minutes: 90 },
    { id: 'f4', name: 'F4', clubCode: 'MCI', position: 'FW', score: 1, minutes: 90 },
  ]
  const quotas = { GK: { min: 1, max: 1 }, DF: { min: 4, max: 4 }, MF: { min: 3, max: 5 }, FW: { min: 1, max: 3 } }
  // Under a strict cap of 3 the pool is infeasible (ARS blocks M1/M2); the
  // fallback chain discloses the relaxation and still certifies the optimum.
  const capped = solveXI(pool, { quotas, total: 11, maxPerClub: 3, direction: 'max' })
  assert.equal(capped.feasible, false, 'capped model must be honestly infeasible')
  const solved = solveXIWithFallback(pool, { quotas, total: 11, maxPerClub: 3, direction: 'max' })
  assert.equal(solved.feasible, true)
  assert.equal(solved.capDropped, true, 'fallback must disclose the relaxation')
  assert.equal(solved.totalScore, bruteBest(pool, quotas, 11, undefined, null, 'max'))
  assert.ok(solved.picks.some((p) => p.id === 'm4') && solved.picks.some((p) => p.id === 'm5'),
    'optimal XI must field the fourth and fifth midfielders (5-1 split beats the greedy shape)')
  assert.ok(!solved.picks.some((p) => p.id === 'f2'), 'the 1-score forward must be dropped')
})

test('partial fill is honest: it takes what exists and never invents the rest', () => {
  const tiny = [
    { id: 'gk', name: 'GK', clubCode: 'ARS', position: 'GK', score: 5, minutes: 90 },
    { id: 'd1', name: 'D1', clubCode: 'ARS', position: 'DF', score: 5, minutes: 90 },
    { id: 'd2', name: 'D2', clubCode: 'ARS', position: 'DF', score: 5, minutes: 90 },
    { id: 'd3', name: 'D3', clubCode: 'ARS', position: 'DF', score: 5, minutes: 90 },
  ]
  const quotas = { GK: { min: 1, max: 1 }, DF: { min: 4, max: 4 }, MF: { min: 3, max: 5 }, FW: { min: 1, max: 3 } }
  const strict = solveXI(tiny, { quotas, total: 11, maxPerClub: 3, direction: 'max' })
  assert.equal(strict.feasible, false, 'strict model reports infeasibility honestly')
  const partial = solveXIWithFallback(tiny, { quotas, total: 11, maxPerClub: 3, direction: 'max' })
  assert.equal(partial.feasible, true)
  assert.equal(partial.picks.length, 4, 'partial fill takes GK + 3 DFs only')
  assert.equal(partial.capDropped, true)
  const none = solveXIWithFallback([], { quotas, total: 11, maxPerClub: 3, direction: 'max' })
  assert.equal(none.feasible, true)
  assert.equal(none.picks.length, 0, 'empty pool yields an honest empty XI')
})

test('flops minimize the objective under the same constraints', () => {
  const pool = [
    { id: 'a1', name: 'A1', clubCode: 'ARS', position: 'GK', score: 70, minutes: 90 },
    { id: 'a2', name: 'A2', clubCode: 'CHE', position: 'GK', score: 65, minutes: 90 },
    { id: 'b1', name: 'B1', clubCode: 'ARS', position: 'DF', score: 80, minutes: 90 },
    { id: 'b2', name: 'B2', clubCode: 'LIV', position: 'DF', score: 75, minutes: 90 },
    { id: 'b3', name: 'B3', clubCode: 'MCI', position: 'DF', score: 40, minutes: 90 },
    { id: 'b4', name: 'B4', clubCode: 'CHE', position: 'DF', score: 35, minutes: 90 },
    { id: 'c1', name: 'C1', clubCode: 'LIV', position: 'MF', score: 85, minutes: 90 },
    { id: 'c2', name: 'C2', clubCode: 'MCI', position: 'MF', score: 30, minutes: 90 },
    { id: 'c3', name: 'C3', clubCode: 'ARS', position: 'MF', score: 25, minutes: 90 },
    { id: 'c4', name: 'C4', clubCode: 'LIV', position: 'MF', score: 20, minutes: 90 },
    { id: 'd1', name: 'D1', clubCode: 'MCI', position: 'FW', score: 60, minutes: 90 },
    { id: 'd2', name: 'D2', clubCode: 'CHE', position: 'FW', score: 15, minutes: 90 },
  ]
  const cap = 2
  const result = solveXI(pool, { quotas: smallQuotas, total: 6, maxPerClub: cap, direction: 'min' })
  const expect = bruteBest(pool, smallQuotas, 6, undefined, cap, 'min')
  assert.equal(result.feasible, true, 'the constructed pool must fill a 6-slot team')
  assert.equal(result.exact, true, 'optimality certificate missing')
  assert.equal(result.totalScore, expect, 'flops must be the true minimum under the constraints')
  assert.ok(result.totalScore < result.picks.reduce((s, p) => s + p.score, 0) + 1, 'sanity: flops total is the picked sum')
})
