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
 * @param {Array<string|Date>} dates  tasting timestamps
 * @param {Date} [today]
 * @returns {{ weeks: number, loggedThisWeek: boolean }}
 */
export function weekStreak(dates, today = new Date()) {
  const valid = (dates || []).map(d => new Date(d)).filter(d => !isNaN(d.getTime()))
  if (!valid.length) return { weeks: 0, loggedThisWeek: false }
  const thisWeek = isoWeek(today)
  const lastWeek = prevIsoWeek(thisWeek)
  const weeks = [...new Set(valid.map(isoWeek))].sort().reverse()
  if (weeks[0] !== thisWeek && weeks[0] !== lastWeek) return { weeks: 0, loggedThisWeek: false }

  let streak = 0
  let expected = weeks[0]
  for (const week of weeks) {
    if (week !== expected) break
    streak++
    expected = prevIsoWeek(expected)
  }
  return { weeks: streak, loggedThisWeek: weeks[0] === thisWeek }
}
