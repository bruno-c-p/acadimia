import type { upcomingDays } from '../lib/date'

type UpcomingDay = ReturnType<typeof upcomingDays>[number]

/** Five day buttons. Days that already have a workout read in chalk, empty ones in muted. */
export function DayPicker({
  label,
  days,
  selected,
  planned,
  disabled = false,
  onPick,
}: {
  label: string
  days: UpcomingDay[]
  selected?: string
  planned: Set<string> | undefined
  disabled?: boolean
  onPick: (key: string) => void
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-5 gap-2">
      {days.map((item) => (
        <button
          key={item.key}
          type="button"
          disabled={disabled}
          aria-pressed={selected === undefined ? undefined : selected === item.key}
          onClick={() => onPick(item.key)}
          className={`flex h-14 flex-col items-center justify-center rounded-lg ${
            selected === item.key
              ? 'bg-chalk text-ink'
              : planned === undefined
                ? 'animate-pulse bg-surface text-muted motion-reduce:animate-none'
                : planned.has(item.key)
                  ? 'bg-surface text-chalk'
                  : 'bg-surface text-muted'
          }`}
        >
          <span className="text-xs font-semibold uppercase">{item.weekday}</span>
          <span className="font-display text-lg font-bold">{item.day}</span>
        </button>
      ))}
    </div>
  )
}
