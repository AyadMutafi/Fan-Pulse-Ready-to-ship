'use client'
interface FanTalkPanelProps {
  teamCodes: string[]
  matchLabel?: string
  /** The Match.id this panel belongs to. When provided, the API scopes posts
   *  to THIS match only — preventing posts from a different match (that
   *  shares a team code) from bleeding in. */
  matchId?: string
}
export function FanTalkPanel({ matchLabel }: FanTalkPanelProps) {
  return (
    <section className="p-4">
      <h3>{matchLabel} · Fan talk</h3>
      <p>Awaiting enough fan reactions</p>
      <p>Post collection unavailable</p>
    </section>
  )
}
