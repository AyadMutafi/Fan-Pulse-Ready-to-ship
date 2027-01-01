const sections = ['home','transfers','sentiments','totw','fpl'] as const
const values = {
  section_view: sections,
  deep_link_landing: [...sections,'rate-results','club-vote'],
  source_link_click: sections,
  vote_cast: ['heat','fair'],
} as const

export const siteId = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID
export function configured(id?:string): id is string {
  return !!id && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)
}

// Only a fixed event name and a closed set of category slugs cross the relay.
export function visitorEvent(name:string, scope:string) {
  if (!Object.hasOwn(values,name)) return
  const allowed: readonly string[] = values[name as keyof typeof values]
  if (allowed.includes(scope)) return {name,url:'/'+scope}
}

export function track(name:keyof typeof values, scope:string) {
  if (!configured(siteId) || navigator.doNotTrack==='1' || !visitorEvent(name,scope)) return
  void fetch('/api/metrics', {
    method:'POST', credentials:'omit', referrerPolicy:'no-referrer', keepalive:true,
    headers:{'X-FanPulse-Event':name,'X-FanPulse-Category':scope},
  }).catch(()=>{}) // Telemetry must never block a vote or navigation.
}
