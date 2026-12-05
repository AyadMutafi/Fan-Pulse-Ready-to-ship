'use client'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
export interface MatchData {
  id: string
  homeTeam: { code: string; name: string; flag: string; sentiment: number }
  awayTeam: { code: string; name: string; flag: string; sentiment: number }
  homeScore: number
  awayScore: number
  score: string
  status: string // 'live' | 'completed' | 'upcoming'
  league: string
  group: string
  minute: number | null
}

interface Props {
  match: MatchData | null
  isOpen: boolean
  onClose: () => void
}

export function MatchMomentumModal({ match, isOpen, onClose }: Props) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogTitle>
          {match
            ? match.homeTeam.name + ' · ' + match.awayTeam.name
            : 'Match pulse'}
        </DialogTitle>
        <DialogDescription>Awaiting enough fan reactions</DialogDescription>
        <p>Sentiment timeline and reaction volume unavailable</p>
      </DialogContent>
    </Dialog>
  )
}
export default MatchMomentumModal
