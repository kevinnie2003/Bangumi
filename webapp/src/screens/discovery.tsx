/** 发现 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { fetchCalendar, fetchTrending } from '../lib/api'
import { compact, SUBJECT_TYPES } from '../lib/format'
import { airTime, useOnAir, weekdayOf, WEEKDAYS } from '../lib/onair'
import { useQuery } from '../lib/query'
import { push } from '../lib/router'
import { me } from '../lib/session'
import type { SubjectType } from '../lib/types'
import { Section, Status } from '../ui/common'
import { Icon, type IconName } from '../ui/icon'
import { SubjectCard } from '../ui/items'
import { Scroll } from '../ui/scroll'

const HOUR = 60 * 60 * 1000

export const useCalendar = () => useQuery('calendar', fetchCalendar, { ttl: 6 * HOUR })

const season = () => {
  const date = new Date()
  return { year: date.getFullYear(), month: Math.floor(date.getMonth() / 3) * 3 + 1 }
}

const MENU: { label: string; icon: IconName; open: () => void }[] = [
  { label: '排行榜', icon: 'chart', open: () => push('Rank', { type: 2 }) },
  { label: '每日放送', icon: 'calendar', open: () => push('Calendar') },
  {
    label: '新番',
    icon: 'star-outline',
    open: () => push('Rank', { type: 2, sort: 'collects', title: '新番', ...season() })
  },
  { label: '搜索', icon: 'search', open: () => push('Search', {}) },
  { label: '目录', icon: 'folder', open: () => push('Indexes') },
  {
    label: '热门',
    icon: 'heart-outline',
    open: () => push('Rank', { type: 2, sort: 'trends', title: '热门' })
  },
  {
    label: '好友',
    icon: 'account',
    open: () => (me.value ? push('Friends', { username: me.value.username }) : push('Login'))
  },
  { label: '设置', icon: 'settings', open: () => push('Settings') }
]

export function Discovery() {
  const calendar = useCalendar()
  const [version, setVersion] = useState(0)

  return (
    <Scroll
      onRefresh={async () => {
        setVersion(version + 1)
        await calendar.refresh()
      }}
    >
      <div class='discovery-menu'>
        {MENU.map(({ label, icon, open }) => (
          <button key={label} onClick={open}>
            <span>
              <Icon name={icon} size={24} />
            </span>
            {label}
          </button>
        ))}
      </div>
      <Today calendar={calendar} />
      {SUBJECT_TYPES.map(({ type, label }) => (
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
