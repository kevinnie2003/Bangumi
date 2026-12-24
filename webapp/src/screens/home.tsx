/** 进度 */
import { memo } from 'preact/compat'
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { fetchMarkedEpisodes, fetchUnreadCount } from '../lib/api'
import {
  doingKey,
  fetchDoing,
  isAired,
  markEpisodes,
  marksKey,
  nextEpisode,
  setBookProgress,
  watchedCount
} from '../lib/collect'
import { titleOf, typeLabel } from '../lib/format'
import { airTime, useOnAir, weekdayOf } from '../lib/onair'
import { useQuery } from '../lib/query'
import { push } from '../lib/router'
import { me, session } from '../lib/session'
import { settings } from '../lib/settings'
import type { Collected, SubjectType } from '../lib/types'
import { IconButton, List, LogoHeader, Status } from '../ui/common'
import { EpisodeGrid } from '../ui/episode-grid'
import { Icon } from '../ui/icon'
import { Cover } from '../ui/image'
import { manage } from '../ui/manage'
import { toastError } from '../ui/overlay'
import { Pager } from '../ui/pager'
import { ActiveContext, Scroll } from '../ui/scroll'

const DAY = 24 * 60 * 60 * 1000

export function Home() {
  return (
    <>
      <LogoHeader
        left={<Notify />}
        right={
          <>
            <IconButton name='calendar' label='每日放送' onClick={() => push('Calendar')} />
            <IconButton name='search' label='搜索' onClick={() => push('Search', {})} />
          </>
        }
      />
      {session.value.isExpired && (
        <button class='notice' onClick={() => push('Login')}>
          登录状态已过期, 点按重新登录
        </button>
      )}
      {me.value ? <Progress key={me.value.username} /> : <Guest />}
    </>
  )
}

export const unreadKey = 'unread'

function Notify() {
  const isActive = useContext(ActiveContext)
  const { data, refresh } = useQuery(unreadKey, fetchUnreadCount, {
    ttl: 60 * 1000,
    enabled: !!me.value
  })
  useEffect(() => {
    if (!isActive || !me.value) return
    const check = () => document.visibilityState === 'visible' && refresh()
    const timer = setInterval(check, 3 * 60 * 1000)
    return () => clearInterval(timer)
  }, [isActive, me.value?.username])
  return (
    <IconButton name='mail' label='电波提醒' badge={data?.count} onClick={() => push('Notices')} />
  )
}

const Guest = () => (
  <div class='state state-page'>
    <p>登录后管理进度</p>
    <button class='button button-main' onClick={() => push('Login')}>
      登录
    </button>
  </div>
)

function Progress() {
  const { hasGame } = settings.value
  const queries: Record<number, ReturnType<typeof useDoing>> = {
    2: useDoing(2),
    1: useDoing(1),
    6: useDoing(6),
    4: useDoing(4, hasGame)
  }
  const types: SubjectType[] = hasGame ? [2, 1, 6, 4] : [2, 1, 6]
  const refresh = () => Promise.all(types.map(type => queries[type].refresh()))

  return (
    <Pager key={String(hasGame)} tabs={['全部', ...types.map(typeLabel)]}>
      {index => {
        const shown = index ? [types[index - 1]] : types
        const results = shown.map(type => queries[type])
        const loaded = results.filter(result => result.data)
        return (
          <DoingList
            items={loaded.flatMap(result => result.data!)}
            status={{
              data: loaded.length === results.length ? true : undefined,
              isLoading: results.some(result => result.isLoading),
              error: results.find(result => result.error)?.error,
              refresh
            }}
          />
        )
      }}
    </Pager>
  )
}

const useDoing = (type: SubjectType, enabled = true) =>
  useQuery(doingKey(type), () => fetchDoing(type), { ttl: 2 * 60 * 1000, enabled })

interface DoingListProps {
  items: Collected[]
  status: Parameters<typeof Status>[0]
}

function DoingList({ items, status }: DoingListProps) {
  const [keyword, setKeyword] = useState('')
  const onAir = useOnAir()
  const { homeSort } = settings.value

  const list = useMemo(() => {
    const text = keyword.trim().toLowerCase()
    const matched = text
      ? items.filter(({ subject }) =>
          `${subject.nameCN} ${subject.name}`.toLowerCase().includes(text)
        )
      : items
    const weekday = weekdayOf(Date.now())
    const orderOf = ({ subject }: Collected) => {
      const time = homeSort === 'airing' && onAir?.[subject.id]
      if (!time) return DAY * 8
      // 今天的在最前, 之后按距离下次放送的天数
      const start = new Date(time)
      const minutes = (start.getHours() * 60 + start.getMinutes()) * 60 * 1000
      return ((weekdayOf(time) - weekday + 7) % 7) * DAY + minutes
    }
    return [...matched].sort((a, b) => orderOf(a) - orderOf(b) || b.updatedAt - a.updatedAt)
  }, [items, keyword, homeSort, onAir])

  return (
    <Scroll onRefresh={async () => status.refresh()}>
      <div class='home-search'>
        <label class='search-field'>
          <Icon name='search' size={18} />
          <input
            type='search'
            enterkeyhint='search'
            placeholder={items.length ? `${items.length} 部, 输入名称筛选` : ''}
            value={keyword}
            onInput={event => setKeyword(event.currentTarget.value)}
          />
          {keyword && (
            <button aria-label='清除' onClick={() => setKeyword('')}>
              <Icon name='clear' size={18} />
            </button>
          )}
        </label>
      </div>
      <List key={keyword} items={list} initial={8} step={8}>
        {item => <Card key={item.subject.id} item={item} airAt={onAir?.[item.subject.id]} />}
      </List>
      {!items.length && <Status {...status} />}
      {status.data !== undefined && !list.length && <div class='state'>没有正在进行的条目</div>}
    </Scroll>
  )
}

const Card = memo(({ item, airAt }: { item: Collected; airAt?: number }) => {
  const { subject } = item
  const [isOpen, setIsOpen] = useState(false)
  const [isVisible, setIsVisible] = useState(false)
  const card = useRef<HTMLElement>(null)
  const hasEpisodes = subject.type === 2 || subject.type === 6
  const marks = useQuery(marksKey(subject.id), () => fetchMarkedEpisodes(subject.id), {
    ttl: 6 * 60 * 60 * 1000,
    enabled: hasEpisodes && isVisible
  })
  const next = nextEpisode(marks.data)
  const epStatus = hasEpisodes && marks.data ? watchedCount(marks.data) : Math.max(0, item.epStatus)
  const volStatus = Math.max(0, item.volStatus)
  const title = titleOf(subject)
  const isToday = airAt !== undefined && weekdayOf(airAt) === weekdayOf(Date.now())

  useEffect(() => {
    if (!hasEpisodes) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setIsVisible(true)
        observer.disconnect()
      },
      { rootMargin: '200px 0px' }
    )
    observer.observe(card.current!)
    return () => observer.disconnect()
  }, [])

  const total = hasEpisodes
    ? marks.data?.filter(({ episode }) => episode.type === 0).length || subject.eps
    : subject.eps

  const openManage = () =>
    manage({ id: subject.id, type: subject.type, title, tags: subject.tags, interest: item })

  const markNext = async () => {
    if (!next) return
    try {
      await markEpisodes(subject.id, [next.id], 2)
      const isLast =
        marks.data!.filter(({ episode }) => episode.type === 0).pop()?.episode.id === next.id
      if (isLast)
        manage({
          id: subject.id,
          type: subject.type,
          title,
          tags: subject.tags,
          interest: { ...item, type: 2 }
        })
    } catch (error) {
      toastError(error)
    }
  }

  return (
    <article ref={card} class='card'>
      <div
        class='row card-main'
        onClick={() => push('Subject', { id: subject.id, title, cover: subject.cover })}
      >
        <Cover src={subject.cover} width={80} />
        <div class='item-body'>
          <div class='row gap'>
            <h3 class='title clamp-2 grow'>{title}</h3>
            {isToday && <span class='tag tag-main'>今天 {airTime(airAt)}</span>}
          </div>
          <div class='sub small'>
            {subject.type === 4
              ? [subject.date, typeLabel(4)].filter(Boolean).join(' · ')
              : typeLabel(subject.type)}
            {item.rate ? ` · 我的评分 ${item.rate}` : ''}
          </div>
          <div class='card-actions' onClick={event => event.stopPropagation()}>
            {hasEpisodes && (
              <button
                class='card-progress'
                onClick={() => setIsOpen(!isOpen)}
                aria-label='展开章节'
              >
                <strong>{epStatus}</strong> / {total || '?'}{' '}
                <Icon name={isOpen ? 'down' : 'right'} size={18} />
              </button>
            )}
            {subject.type === 1 && (
              <span class='card-progress'>
                <strong>{epStatus}</strong> 话 <strong>{volStatus}</strong> 卷
              </span>
            )}
            <span class='grow' />
            {next && isAired(next) && (
              <button class='card-next' aria-label={`看过第 ${next.sort} 话`} onClick={markNext}>
                <Icon name='check-circle' size={22} /> {next.sort}
              </button>
            )}
            {subject.type === 1 && (
              <>
                <button
                  class='card-next'
                  aria-label='读完一话'
                  onClick={() =>
                    setBookProgress(subject.id, { epStatus: epStatus + 1 }).catch(toastError)
                  }
                >
                  <Icon name='check-circle' size={22} /> 话
                </button>
                <button
                  class='card-next'
                  aria-label='读完一卷'
                  onClick={() =>
                    setBookProgress(subject.id, { volStatus: volStatus + 1 }).catch(toastError)
                  }
                >
                  <Icon name='check-circle' size={22} /> 卷
                </button>
              </>
            )}
            <button class='card-next' aria-label='管理收藏' onClick={openManage}>
              <Icon name='star-outline' size={22} />
            </button>
          </div>
          {(hasEpisodes || (subject.type === 1 && total > 0)) && (
            <div class='bar'>
              <span style={{ transform: `scaleX(${total ? Math.min(1, epStatus / total) : 0})` }} />
            </div>
          )}
        </div>
      </div>
      {isOpen &&
        (marks.data ? (
          <EpisodeGrid subjectId={subject.id} marks={marks.data} canMark />
        ) : (
          <Status {...marks} />
        ))}
    </article>
  )
})
