/** Use the displayed whole-number club average for both text and emoji. */
export function fanMood(value: number) {
  if (!Number.isFinite(value) || value < 0 || value > 100) return null
  const score = Math.round(value)
  if (score >= 80) return { score, emoji: '🤩', label: 'Thrilled' }
  if (score >= 65) return { score, emoji: '😊', label: 'Happy' }
  if (score >= 45) return { score, emoji: '😐', label: 'Neutral' }
  if (score >= 25) return { score, emoji: '😟', label: 'Worried' }
  return { score, emoji: '😡', label: 'Angry' }
}
