// Weekly tasting streak, computed from the dram logs already loaded in the
// app. Mirrors calcStreak() in scripts/process-reengagement.js so the number
// shown in the app matches the one used in e-mails.

export function isoWeek(date) {
  // Midnight UTC: a time of day would push the week number up by one in
  // years where 1 January is not a Thursday (e.g. all of 2027).
  const src = new Date(date)
  const d = new Date(Date.UTC(src.getUTCFullYear(), src.getUTCMonth(), src.getUTCDate()))
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7)
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

export function prevIsoWeek(weekStr) {
  const [year, wStr] = weekStr.split('-W')
  const jan4    = new Date(Date.UTC(parseInt(year), 0, 4))
  const jan4Day = jan4.getUTCDay() || 7
  const monday  = new Date(jan4)
  monday.setUTCDate(jan4.getUTCDate() - (jan4Day - 1) + (parseInt(wStr) - 1) * 7 - 7)
  return isoWeek(monday)
}

/**
 * Current weekly logging streak. One freeze is earned every 4 logged weeks
 * (at most one banked) and is spent automatically to bridge a missed week.
 * @returns {{ weeks: number, loggedThisWeek: boolean, frozen?: boolean }}
 *   `frozen` is set while the current streak is surviving thanks to a freeze.
 */
export function weekStreak(dates, today = new Date()) {
  const logged = [...new Set(
    dates.filter(Boolean).map(d => new Date(d)).filter(d => !Number.isNaN(d.getTime())).map(isoWeek)
  )].sort()
  const thisWeek = isoWeek(today)

  // Weeks without a log between two logged (or current) weeks, capped at 2.
  const missedBetween = (from, to) => {
    let w = prevIsoWeek(to)
    let n = 0
    while (w > from && n < 2) { n++; w = prevIsoWeek(w) }
    return n
  }

  let weeks = 0
  let freezes = 0
  let frozenAt = 0 // streak length when a freeze was last spent
  let prev = null
  for (const week of logged.filter(w => w <= thisWeek)) {
    const missed = prev ? missedBetween(prev, week) : 0
    if (missed > freezes) { weeks = 0; freezes = 0; frozenAt = 0 }
    else if (missed) { freezes -= missed; frozenAt = weeks + 1 }
    weeks++
    if (weeks % 4 === 0) freezes = 1
    prev = week
  }

  const loggedThisWeek = prev === thisWeek
  const missed = prev && !loggedThisWeek ? missedBetween(prev, thisWeek) : 0
  if (!prev || missed > freezes) return { weeks: 0, loggedThisWeek: false }
  const frozen = missed > 0 || (frozenAt > 0 && weeks === frozenAt)
  return frozen ? { weeks, loggedThisWeek, frozen } : { weeks, loggedThisWeek }
}
