/** 发现 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { fetchCalendar, fetchTrending } from '../lib/api'
import { compact, SUBJECT_TYPES } from '../lib/format'
import { airTime, useOnAir, weekdayOf, WEEKDAYS } from '../lib/onair'
import { useQuery } from '../lib/query'
import { push } from '../lib/router'
import { settings } from '../lib/settings'
import type { SubjectType } from '../lib/types'
import { Section, Status } from '../ui/common'
import { SubjectCard } from '../ui/items'
import { Scroll } from '../ui/scroll'
import { MenuGrid } from './channels'

const HOUR = 60 * 60 * 1000

export const useCalendar = () => useQuery('calendar', fetchCalendar, { ttl: 6 * HOUR })

export function Discovery() {
  const calendar = useCalendar()
  const [version, setVersion] = useState(0)
  const { menu, menuColumns, hasToday, trendingTypes } = settings.value

  return (
    <Scroll
      onRefresh={async () => {
        setVersion(version + 1)
        await calendar.refresh()
      }}
    >
      <MenuGrid keys={menu} columns={menuColumns} />
      {hasToday && <Today calendar={calendar} />}
      {SUBJECT_TYPES.filter(({ type }) => trendingTypes.includes(type)).map(({ type, label }) => (
        <Trending key={type} type={type} label={label} version={version} />
      ))}
    </Scroll>
  )
}

function Today({ calendar }: { calendar: ReturnType<typeof useCalendar> }) {
  const onAir = useOnAir()
  const weekday = weekdayOf(Date.now())
  const items = useMemo(() => {
    const minutesOf = (id: number) => {
      const time = onAir?.[id]
      return time ? new Date(time).getHours() * 60 + new Date(time).getMinutes() : Infinity
    }
    return [...(calendar.data?.[weekday] || [])].sort((a, b) => {
      const order = minutesOf(a.subject.id) - minutesOf(b.subject.id)
      return order || b.watchers - a.watchers
    })
  }, [calendar.data, onAir, weekday])
  if (calendar.data && !items.length) return null
  const watchers = items.reduce((sum, item) => sum + item.watchers, 0)

  return (
    <Section
      title='今日放送'
      extra={
        items.length > 0 && (
          <span class='sub small'>
            {WEEKDAYS[weekday]} {items.length} 部, 共 {compact(watchers)} 人收看
          </span>
        )
      }
      onMore={() => push('Calendar')}
    >
      {items.length ? (
        <div class='hscroll'>
          {items.map(({ subject, watchers: count }) => (
            <SubjectCard
              key={subject.id}
              subject={subject}
              note={[airTime(onAir?.[subject.id]), `${compact(count)} 人`]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </div>
      ) : (
        <Status {...calendar} />
      )}
    </Section>
  )
}

/** 滚动到附近时再加载 */
function Trending({ type, label, version }: { type: SubjectType; label: string; version: number }) {
  const element = useRef<HTMLDivElement>(null)
  const [isNear, setIsNear] = useState(false)
  const query = useQuery(`trending|${type}`, () => fetchTrending(type), {
    ttl: HOUR,
    enabled: isNear
  })

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setIsNear(true)
        observer.disconnect()
      },
      { rootMargin: '400px 0px' }
    )
    observer.observe(element.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (version && isNear) query.refresh()
  }, [version])

  return (
    <div ref={element} class='trending'>
      <Section
        title={label}
        onMore={() => push('Rank', { type, sort: 'trends', title: `热门${label}` })}
      >
        {query.data ? (
          <div class='hscroll'>
            {query.data.data.map(({ subject, count }) => (
              <SubjectCard key={subject.id} subject={subject} note={`${compact(count)} 人关注`} />
            ))}
          </div>
        ) : (
          <Status {...query} />
        )}
      </Section>
    </div>
  )
}
