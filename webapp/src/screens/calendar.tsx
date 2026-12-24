/** 每日放送 */
import { useEffect, useMemo, useRef } from 'preact/hooks'
import { compact } from '../lib/format'
import { airTime, useOnAir, weekdayOf, WEEKDAYS } from '../lib/onair'
import type { SlimSubject } from '../lib/types'
import { Header, Status } from '../ui/common'
import { SubjectItem } from '../ui/items'
import { Pager } from '../ui/pager'
import { Scroll } from '../ui/scroll'
import { useCalendar } from './discovery'

const LABELS = ['一', '二', '三', '四', '五', '六', '日']

export function Calendar() {
  const calendar = useCalendar()
  const onAir = useOnAir()
  const today = weekdayOf(Date.now())

  const days = useMemo(() => {
    const result: { subject: SlimSubject; watchers: number; time?: number }[][] = [
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      []
    ]
    Object.entries(calendar.data || {}).forEach(([day, items]) =>
      items.forEach(item => {
        const time = onAir?.[item.subject.id]
        // 按本地时间归入对应的日期
        result[time ? weekdayOf(time) : Number(day)].push({ ...item, time })
      })
    )
    const orderOf = (time?: number) =>
      time ? new Date(time).getHours() * 60 + new Date(time).getMinutes() : 1440
    result.forEach(items =>
      items.sort((a, b) => orderOf(a.time) - orderOf(b.time) || b.watchers - a.watchers)
    )
    return result
  }, [calendar.data, onAir])

  return (
    <div class='screen'>
      <Header title='每日放送' />
      <Pager tabs={LABELS} initial={today - 1}>
        {index => (
          <Scroll onRefresh={calendar.refresh}>
            <div class='day'>
              {WEEKDAYS[index + 1]}
              {index + 1 === today && ' · 今天'}
            </div>
            {index + 1 === today && <NowScroller items={days[index + 1]} />}
            {days[index + 1].map(({ subject, watchers, time }) => (
              <SubjectItem
                key={subject.id}
                subject={subject}
                before={<span class='air-time'>{airTime(time) || '--:--'}</span>}
                note={<span class='nowrap'>{compact(watchers)} 人在看</span>}
              />
            ))}
            <Status {...calendar} />
          </Scroll>
        )}
      </Pager>
    </div>
  )
}

/** 打开时滚动到当前时间附近 */
function NowScroller({ items }: { items: { time?: number }[] }) {
  const mark = useRef<HTMLSpanElement>(null)
  const isDone = useRef(false)
  const hasTimes = items.some(item => item.time)

  useEffect(() => {
    if (!hasTimes || isDone.current) return
    isDone.current = true
    const now = new Date().getHours() * 60 + new Date().getMinutes()
    const index = items.findIndex(({ time }) => {
      const date = new Date(time || 0)
      return time && date.getHours() * 60 + date.getMinutes() >= now
    })
    if (index < 2) return
    const rows = mark.current!.parentElement!.querySelectorAll<HTMLElement>('.item')
    mark.current!.closest('.scroll')!.scrollTop = rows[index - 1].offsetTop
  }, [hasTimes])

  return <span ref={mark} hidden />
}
