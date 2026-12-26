// Public-page recheck only, no cookies, credentials, proxies or model calls.
// Fixed, reviewed URLs only. Do not follow redirects or retry blocked sites.
import rows from '../tests/fixtures/fan-language.json' with {type:'json'}
const urls=[...new Set(rows.map(r=>r.url.split('#')[0]))]
const hosts=new Set(['forum.gunners.fr','foros.acb.com','indiosrojiblancos.foroactivo.com','www.forumscp.com','www.vecchiasignora.com','forum.fanclub.ro','fcsteaua.ro','vb.alhilal.com','arsenal-mania.com','barcissim.blogspot.com'])
const norm=s=>s.normalize('NFC').replace(/\s+/g,' ').trim()
export function visible(html) {
  return norm(html.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<[^>]+>/g,' ').replace(/&#(x[0-9a-f]+|\d+);/gi,(_,v)=>String.fromCodePoint(v[0]==='x'?parseInt(v.slice(1),16):Number(v)))
    .replace(/&nbsp;/g,' ').replace(/&apos;/g,"'").replace(/&rsquo;/g,'’').replace(/&amp;/g,'&'))
}
if (import.meta.main) {
  const matched=[]
  await Promise.all([...hosts].map(async host=>{
    for (const url of urls.filter(u=>new URL(u).hostname===host)) {
      if (!url.startsWith('https://'+host+'/')) throw Error('Unexpected URL')
      try {
        const res=await fetch(url,{redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(12000)})
        if (!res.ok) { console.error(host,res.status); break }
        const bytes=await res.arrayBuffer()
        const charset=res.headers.get('content-type')?.match(/charset=([\w-]+)/i)?.[1]??'utf-8'
        const body=visible(new TextDecoder(charset).decode(bytes))
        const found=rows.filter(r=>r.url.split('#')[0]===url && body.includes(norm(r.excerpt)))
        matched.push(...found)
        console.error(host,found.length)
        await new Promise(resolve=>setTimeout(resolve,1250))
      } catch { console.error(host,'unavailable'); break }
    }
  }))
  console.log(JSON.stringify(rows.filter(r=>matched.includes(r)),null,2))
  if(matched.length!==rows.length) process.exitCode=2
}
