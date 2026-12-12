'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { createTOTWCard, totwShareText } from '@/lib/totw-share'
import { TOTW_AWAITING_REACTIONS, type TOTWData } from '@/lib/totw-view'

export function TOTWShareDialog({ data, onClose, onReturnFocus }: { data: TOTWData; onClose: () => void; onReturnFocus: () => void }) {
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null)
  const [status, setStatus] = useState('Generating card…')
  const filename = `fan-pulse-${data.type}-matchweek-${data.matchweek}.png`
  useEffect(() => {
    let cancelled = false
    createTOTWCard(data).then(async blob => {
      // data: is allowed by the existing image CSP; blob: is not.
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('PNG preview unavailable'))
        reader.readAsDataURL(blob)
      })
      if (!cancelled) {
        setImage({ blob, url })
        setStatus('Your card is ready.')
      }
    }).catch(() => { if (!cancelled) setStatus('Card generation unavailable. Please close and retry.') })
    return () => { cancelled = true }
  }, [data])
  function download() {
    if (!image) return
    const anchor = document.createElement('a')
    anchor.href = image.url
    anchor.download = filename
    document.body.appendChild(anchor); anchor.click(); anchor.remove()
    setStatus('Card downloaded.')
  }
  async function share() {
    if (!image) return
    const file = new File([image.blob], filename, { type: 'image/png' })
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: `Fan Pulse — Matchweek ${data.matchweek}`, text: totwShareText(data), files: [file] })
        setStatus('Card shared.')
        return
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
    }
    download()
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(totwShareText(data))
      setStatus('Team text copied.')
    } catch { setStatus('Clipboard unavailable. Download the card instead.') }
  }
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent mobileSheet onCloseAutoFocus={event => { event.preventDefault(); onReturnFocus() }}>
      <DialogHeader className="pr-12 text-left">
        <DialogTitle className="text-xl leading-tight">Share {data.type === 'flops' ? 'Worst' : 'Best'} XI</DialogTitle>
        <DialogDescription>Matchweek {data.matchweek} · {data.formation} · Fan Pulse</DialogDescription>
      </DialogHeader>
      {image && (
        <img src={image.url} alt={`Fan Pulse ${data.type === 'flops' ? 'Worst' : 'Best'} XI card for Matchweek ${data.matchweek}. ${TOTW_AWAITING_REACTIONS}.`} className="mx-auto max-h-[42dvh] w-auto max-w-full rounded-lg sm:max-h-[50dvh]" />
      )}
      <div className="space-y-1">
        <p className="text-sm font-semibold">{TOTW_AWAITING_REACTIONS}</p>
        <p role="status" className="text-sm text-muted-foreground">{status}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button className="col-span-2 min-h-11" disabled={!image} onClick={share}>Share card</Button>
        <Button className="min-h-11" variant="outline" disabled={!image} onClick={download}>Download PNG</Button>
        <Button className="min-h-11" variant="outline" onClick={copy}>Copy text</Button>
      </div>
    </DialogContent>
  </Dialog>
}
