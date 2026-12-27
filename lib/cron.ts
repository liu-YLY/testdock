// Five numeric fields in browser local time. Parse lists once, before looking for dates.
function field(source: string, min: number, max: number, label: string) {
  const values = new Set<number>()
  for (const piece of source.split(',')) {
    const match = /^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/.exec(piece)
    if (!match || (match[1] === '*' && match[2])) throw new Error(label + '格式无效')
    const start = match[1] === '*' ? min : Number(match[1])
    const end = match[2] ? Number(match[2]) : match[1] === '*' || match[3] ? max : start
    const step = Number(match[3] ?? 1)
    if (start < min || end > max || start > end || step < 1 || !Number.isSafeInteger(step))
      throw new Error(label + '必须在 ' + min + '–' + max + ' 之间，范围升序且步长为正整数')
    for (let i = start; i <= end; i += step) values.add(i)
  }
  return values
}
export function parseSchedule(input: string) {
  const fields = input.trim().split(/\s+/)
  if (fields.length !== 5) throw new Error('请输入五个字段（分 时 日 月 周）')
  const [minute, hour, day, month, weekday] = fields
  const minutes = field(minute, 0, 59, '分钟')
  const hours = field(hour, 0, 23, '小时')
  const days = day === 'L' ? null : field(day, 1, 31, '日')
  const months = field(month, 1, 12, '月份')
  const weekdays = field(weekday, 0, 7, '星期')
  if (weekdays.has(7)) weekdays.add(0)
  return { fields, minutes, hours, days, months, weekdays }
}
export function nextRuns(input: string, now = new Date()) {
  const { fields, minutes, hours, days, months, weekdays } = parseSchedule(input)
  const result: Date[] = []
  let day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  // Even ten leap-day occurrences spanning a non-leap century fit in 48 years.
  const stop = now.getFullYear() + 48
  while (result.length < 10 && day.getFullYear() <= stop) {
    const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
    const dateMatch = days ? days.has(day.getDate()) : next.getDate() === 1
    const weekMatch = weekdays.has(day.getDay())
    const matches =
      fields[2].startsWith('*') || fields[4].startsWith('*') ? dateMatch && weekMatch : dateMatch || weekMatch
    if (months.has(day.getMonth() + 1) && matches) {
      // Advance real minutes, so skipped and repeated wall times behave correctly.
      const start = Math.max(+day, (Math.floor(+now / 60000) + 1) * 60000)
      for (let t = start; t < +next && result.length < 10; t += 60000) {
        const time = new Date(t)
        if (hours.has(time.getHours()) && minutes.has(time.getMinutes())) result.push(time)
      }
    }
    day = next
  }
  if (!result.length) throw new Error('没有可执行的日期，请检查月份与日期。')
  return result
}
