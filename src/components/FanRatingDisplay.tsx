import { ratingLabel, type FanRating } from '@/lib/fan-rating'

export function FanRatingDisplay({ rating, avatar = false }: { rating: FanRating; avatar?: boolean }) {
  return (
    <span
      role="img"
      aria-label={ratingLabel(rating)}
      className={avatar
        ? 'inline-grid place-items-center text-4xl leading-none sm:text-[42px]'
        : 'inline-flex min-h-6 items-center justify-end gap-1 whitespace-nowrap text-xs font-semibold tabular-nums sm:text-sm'}
    >
      <span className={avatar ? undefined : "text-lg leading-none"}>{rating.emoji}</span>
      {!avatar && <span>{rating.score} · {rating.label}</span>}
    </span>
  )
}
