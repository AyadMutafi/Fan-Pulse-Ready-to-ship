import { ratingLabel, type FanRating } from '@/lib/fan-rating'

export function FanRatingDisplay({ rating, corner = false }: { rating: FanRating; corner?: boolean }) {
  return (
    <span
      role="img"
      aria-label={ratingLabel(rating)}
      className={corner
        ? 'absolute -bottom-1 -right-1 rounded-full bg-background px-1 text-xl leading-6'
        : 'inline-flex min-h-6 items-center justify-end gap-1 whitespace-nowrap text-xs font-semibold tabular-nums sm:text-sm'}
    >
      <span className={corner ? undefined : "text-lg leading-none"}>{rating.emoji}</span>
      {!corner && <span>{rating.score} · {rating.label}</span>}
    </span>
  )
}
