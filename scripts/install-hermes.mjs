// Node handles setup. Hermes runs the existing launcher with its own interpreter.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (Number(process.versions.node.split('.')[0]) < 24) throw Error('Install Node.js 24 or later')
const home = homedir()
const profile = process.env.HERMES_HOME || join(home, '.hermes')
const dir = resolve(profile.replace(/^~(?=[/\\]|$)/, () => home), 'scripts')
const worker = fileURLToPath(new URL('./free-monitor.mjs', import.meta.url))
const launcher = readFileSync(new URL('./hermes-fanpulse.py', import.meta.url))
const target = join(dir, 'fanpulse.py')
const config = join(dir, 'fanpulse.json')
const output = join(home, '.fanpulse-review')
const settings = { worker, node: process.execPath, private: output }
if (!existsSync(worker)) throw Error('Keep the installer in the FanPulse checkout')
if (existsSync(target) && !readFileSync(target).equals(launcher)) {
  throw Error('Existing launcher differs. Inspect ' + target)
}
if (existsSync(config)) {
  const current = JSON.parse(readFileSync(config, 'utf8'))
  if (Object.keys(current).length !== 3 || Object.keys(settings).some(k => current[k] !== settings[k])) {
    throw Error('Existing configuration differs. Inspect ' + config)
  }
}
mkdirSync(dir, { recursive: true, mode: 0o700 })
const options = { flag: 'wx', mode: 0o600 }
if (!existsSync(config)) {
  // ASCII escapes also work when the Windows Python locale is not UTF-8.
  const json = JSON.stringify(settings).replace(/[^\x20-\x7e]/g,
    ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'))
  writeFileSync(config, json, options)
}
if (!existsSync(target)) writeFileSync(target, launcher, options)
console.log('Launcher ready:', target)
console.log('Keep this checkout:', worker)
console.log('After the first scan:', join(output, 'health.json'))
console.log('Check hermes cron list before creating a schedule.')
