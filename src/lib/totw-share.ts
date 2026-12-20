import { getTOTWCrestUrl } from '@/lib/totw-crests'
import { evidencedRating } from './fan-rating'
import { completeFanXI, FORMATION_ROWS, getInitials, weeklyMood, xiMoodCaption, type TOTWData } from '@/lib/totw-view'

function loadCrest(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)
  return new Promise(resolve => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    const timeout = window.setTimeout(() => resolve(null), 5000)
    image.onload = () => { window.clearTimeout(timeout); resolve(image) }
    image.onerror = () => { window.clearTimeout(timeout); resolve(null) }
    image.src = url
  })
}

function getShareSlots(data: TOTWData) {
  const slots = new Map<number, TOTWData['players'][number]>()
  for (const player of data.players) {
    if (!slots.has(player.order)) slots.set(player.order, player)
  }
  return slots
}

export function totwShareText(data: TOTWData): string {
  const slots = getShareSlots(data)
  const players = FORMATION_ROWS.flat()
    .map(slot => slots.get(slot))
    .filter(player => player !== undefined)
    .map(player => `${weeklyMood(player)?.emoji ?? ''} ${player.playerName} (${player.teamCode})${player.matchInfo ? ` · Club results: ${player.matchInfo}` : ''}`.trim())
  return [
    `${data.type === 'flops' ? 'Worst' : 'Best'} XI — Matchweek ${data.matchweek} · ${data.formation}`,
    xiMoodCaption(data),
    ...players,
    'Fan Pulse · Feel the Game',
  ].join('\n')
}

/** Canvas export, like FanCardButton: only endpoint evidence, never mock metrics. */
export async function createTOTWCard(data: TOTWData): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Image export unavailable')
  const isFlops = data.type === 'flops'
  const accent = isFlops ? '#f87171' : '#34d399'
  const codes = [...new Set(data.players.map(p => p.teamCode))]
  const crests = new Map(await Promise.all(codes.map(async code => [code, await loadCrest(getTOTWCrestUrl(code))] as const)))
  ctx.fillStyle = '#071c17'
  ctx.fillRect(0, 0, 1080, 1350)
  ctx.fillStyle = accent
  ctx.font = 'bold 24px sans-serif'
  ctx.fillText('FAN PULSE / THE WEEKLY XI', 64, 72)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 62px sans-serif'
  ctx.fillText(completeFanXI(data.players) ? (isFlops ? 'Crisis Radar' : 'Pulse Elite') : 'Matchweek preview', 64, 154)
  ctx.font = '30px sans-serif'
  ctx.fillStyle = '#b1c8bf'
  ctx.fillText(`Matchweek ${data.matchweek} · ${data.formation}`, 64, 210)
  ctx.fillStyle = '#0a3b2c'
  ctx.fillRect(40, 260, 1000, 960)
  ctx.strokeStyle = '#ffffff30'
  ctx.lineWidth = 3
  ctx.strokeRect(64, 284, 952, 912)
  ctx.beginPath(); ctx.moveTo(64, 730); ctx.lineTo(1016, 730); ctx.stroke()
  ctx.beginPath(); ctx.arc(540, 730, 110, 0, Math.PI * 2); ctx.stroke()
  const slots = getShareSlots(data)
  for (let rowIndex = 0; rowIndex < FORMATION_ROWS.length; rowIndex++) {
    const row = FORMATION_ROWS[rowIndex]
    for (let col = 0; col < row.length; col++) {
      const p = slots.get(row[col])
      const x = 64 + 952 * (col + 0.5) / row.length
      const y = 370 + (FORMATION_ROWS.length - rowIndex - 1) * 216
      ctx.textAlign = 'center'
      if (!p) { ctx.fillStyle = '#b1c8bf'; ctx.font = '22px sans-serif'; ctx.fillText('Awaiting', x, y); continue }
      ctx.fillStyle = '#112b23'; ctx.strokeStyle = accent
      ctx.beginPath(); ctx.arc(x, y, 46, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      const crest = crests.get(p.teamCode)
      const mood = evidencedRating(p.sentiment, p.evidenceUrl)
      if (mood) {
        ctx.font = '60px sans-serif'
        ctx.fillText(mood.emoji, x, y + 20)
        ctx.fillStyle = '#ffffff'
        ctx.font = 'bold 22px sans-serif'
        ctx.fillText(String(mood.score), x - 51, y - 32)
      }
      else { ctx.fillStyle = '#ffffff'; ctx.font = 'bold 24px sans-serif'; ctx.fillText(getInitials(p.playerName), x, y + 8) }
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 24px sans-serif'
      // Draw full names on two lines, reducing font only for unusually long words.
      const words = p.playerName.split(/\s+/)
      const lines = ['']
      for (const word of words) {
        const line = lines.length - 1
        const next = `${lines[line]} ${word}`.trim()
        if (ctx.measureText(next).width > 218 && lines.length < 2 && lines[line]) lines.push(word)
        else lines[line] = next
      }
      lines.forEach((line, index) => ctx.fillText(line, x, y + 78 + index * 29, 218))
      ctx.fillStyle = '#b1c8bf'; ctx.font = '20px sans-serif'
      if (crest) ctx.drawImage(crest, x - 79, y + 113, 24, 24)
      ctx.fillText(`${p.teamCode} · ${p.position}`, x, y + 134)
      const matchLines = p.matchInfo ? p.matchInfo.split(' · ') : []
      ctx.font = '18px sans-serif'
      if (matchLines[0]) ctx.fillText(matchLines[0], x, y + 157, 220)
      if (matchLines[1]) {
        const rest = matchLines.length - 2
        ctx.fillText(rest ? `${matchLines[1]} (+${rest})` : matchLines[1], x, y + 179, 220)
      }
    }
  }
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 27px sans-serif'
  ctx.fillText(xiMoodCaption(data), 64, 1253)
  ctx.fillStyle = '#b1c8bf'
  ctx.font = '23px sans-serif'
  ctx.fillText('Fan Pulse · Scorelines are club results', 64, 1296)
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png'))
}
