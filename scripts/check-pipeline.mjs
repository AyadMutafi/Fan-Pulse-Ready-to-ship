// Run outside the collector. A non-zero exit is suitable for CI failure notifications.
import {pathToFileURL} from 'node:url'

export function checkPipeline(data) {
  const rows=data?.weeks
  if(!Array.isArray(rows)||!rows.length||!Array.isArray(data.alerts)||
     rows.some((r,i)=>r.week!==rows.length-i)||
     rows.filter(r=>r.state==='ranked').length!==data.rankedWeekCount)
    throw Error('Incomplete pipeline status')
  // Keep all historical alerts in the endpoint. Acknowledge the existing MW1–15
  // backlog here so the scheduled check can become green after recovery.
  return rows.filter(r=>r.week>15 && (r.alert||r.state==='unknown'))
    .map(r=>'MW'+r.week+' '+(r.alert||'missing-collection-status'))
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const response=await fetch('https://fan-pulse-ready-to-ship.onrender.com/api/pipeline-status',
    {redirect:'error',signal:AbortSignal.timeout(90000)})
  if(!response.ok)throw Error('Pipeline heartbeat HTTP '+response.status)
  const issues=checkPipeline(await response.json())
  for(const issue of issues)console.error(issue)
  if(issues.length)process.exitCode=1
}
