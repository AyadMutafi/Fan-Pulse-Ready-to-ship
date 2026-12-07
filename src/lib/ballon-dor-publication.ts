export function activeEditionYear(value = process.env.BALLON_DOR_ACTIVE_EDITION): number | null {
  if (!value || !/^(20\d{2}|21\d{2})$/.test(value)) return null
  return Number(value)
}

export function activeEditorialPriority(
  score: number | null,
  reason: string | null,
  expiresAt: Date | null,
  now: Date,
): { score: number; reason: string; expiresAt: string } | null {
  if (score === null || !Number.isInteger(score) || score < 0 || score > 100 ||
      !reason?.trim() || !expiresAt || expiresAt.getTime() <= now.getTime()) return null
  return { score, reason: reason.trim(), expiresAt: expiresAt.toISOString() }
}
