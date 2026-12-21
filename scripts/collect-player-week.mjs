// Node 24. Keep all input, checkpoints and reviews outside the public tree.
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { collect, schedule, assess, reviewedCandidate } from '../src/lib/player-collection.ts'
const [, , mode, file] = process.argv
if (!['collect', 'assess'].includes(mode) || !file) throw Error('Use collect or assess and a private assignment JSON path')
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const assignment = read(file)
const windows = schedule(assignment)
const checkpoint = file + '.slots'
const slots = existsSync(checkpoint) ? read(checkpoint) : []
if (mode === 'collect') {
  if (!process.env.X_BEARER_TOKEN) throw Error('Set X_BEARER_TOKEN in the worker environment')
  for (const w of windows) {
    if (slots.some(s => s.key === w.key && s.start === w.start && s.end === w.end && s.query === w.query)) continue
    if (Date.now() < Date.parse(w.end) + 30000) continue
    if (Date.now() > Date.parse(assignment.fullTime) + 48 * 3600000) throw Error('Ingestion grace expired')
    slots.push(await collect(w, process.env.X_BEARER_TOKEN))
    writeFileSync(checkpoint + '.tmp', JSON.stringify(slots, null, 2), { mode: 0o600 })
    renameSync(checkpoint + '.tmp', checkpoint)
  }
  console.log('Completed searches', slots.length, '/', windows.length)
} else {
  const review = read(file + '.review')
  const cleared = review.cleared === true && review.singleAppearance === true &&
    Boolean(review.reviewer?.trim()) && review.fixtureId === assignment.fixtureId && review.playerId === assignment.playerId
  console.log(JSON.stringify({ assignment, ...assess(assignment, slots, review.decisions, cleared), fanCandidate: reviewedCandidate(assignment, slots, review, cleared) }, null, 2))
}
