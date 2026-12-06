'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import type { TOTWPlayerData } from '@/lib/totw-view'

const COMPONENTS = ['Match Performance', 'Fan Sentiment', 'AI Narrative', 'Momentum']

export function TOTWPulseDialog({ player, onClose, onReturnFocus }: { player: TOTWPlayerData; onClose: () => void; onReturnFocus: () => void }) {
  const [finished, setFinished] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    // TOTW exposes no pulse player ID. This namespaced lookup cannot collide
    // with a WC selection ID; never map an EPL player to WC data by name.
    const lookup = `epl:${player.teamCode}:${player.playerName}`
    fetch(`/api/pulse-score?playerId=${encodeURIComponent(lookup)}`, { signal: controller.signal })
      .then(response => {
        if (!controller.signal.aborted) {
          console.info('[TOTW pulse gap] EPL identity mapping unavailable', { lookup, status: response.status })
          setFinished(true)
        }
      }).catch(error => {
        if (!controller.signal.aborted) {
          console.info('[TOTW pulse gap] Breakdown request unavailable', { lookup, reason: String(error) })
          setFinished(true)
        }
      })
    return () => controller.abort()
  }, [player.teamCode, player.playerName])
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto [&_[data-slot=dialog-close]]:min-h-11 [&_[data-slot=dialog-close]]:min-w-11" onCloseAutoFocus={event => { event.preventDefault(); onReturnFocus() }}>
      <DialogHeader><DialogTitle className="pr-8">{player.playerName} · Pulse breakdown</DialogTitle><DialogDescription>{player.teamCode} · {player.position}</DialogDescription></DialogHeader>
      <p role="status" className="text-sm text-muted-foreground">{finished ? 'Pulse breakdown unavailable for this EPL player. Awaiting EPL data integration.' : 'Checking pulse breakdown…'}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{COMPONENTS.map(label => <div key={label} className="rounded-xl border p-3"><h3 className="text-sm font-semibold">{label}</h3><p className="mt-2 text-sm text-muted-foreground">Unavailable</p></div>)}</div>
    </DialogContent>
  </Dialog>
}
