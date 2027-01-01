// Run once from the reviewed checkout. This never edits the collection job.
import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'

const stop = Date.parse('2027-01-09T00:00:00Z')
const name = 'fanpulse-launch-health'
const filename = 'fanpulse-health.py'
const windows = process.platform === 'win32'
const profile = process.env.HERMES_HOME || (windows
  ? join(process.env.LOCALAPPDATA, 'hermes') : join(homedir(), '.hermes'))
const dir = join(profile,'scripts')
const target = join(dir,filename)
const source = readFileSync(new URL(filename,import.meta.url))
const run = args => execFileSync('hermes', ['cron', ...args], {encoding:'utf8',windowsHide:true})
const remaining = Math.floor((stop-Date.now())/840000)
if (remaining<1) throw Error('The free launch monitor has expired.')
if (!existsSync(join(dir,'fanpulse.json'))) throw Error('Set HERMES_HOME to the profile containing scripts/fanpulse.json.')
const jobs = run(['list'])
if (jobs.includes(name) || jobs.includes(filename)) throw Error('Health job already exists. Check hermes cron list.')
mkdirSync(dir,{recursive:true})
if (!existsSync(target)) writeFileSync(target,source,{flag:'wx',mode:0o600})
if (!source.equals(readFileSync(target))) throw Error('Different launcher already exists. Inspect '+target)
console.log(run(['create','every 14m','--no-agent','--script',filename,'--deliver','local',
  '--name',name,'--catch-up','off','--jitter-seconds','0','--repeat',String(Math.min(720,remaining))]))
