/** 进度 */
import { memo } from 'preact/compat'
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { fetchMarkedEpisodes, fetchUnreadCount, type MarkedEpisode } from '../lib/api'
import {
  doingKey,
  fetchDoing,
  findDoing,
  isAired,
  markEpisodes,
  marksKey,
  nextEpisode,
  setBookProgress,
  watchedCount
} from '../lib/collect'
import { calendarUrl } from '../lib/calendar'
import { titleOf, typeLabel } from '../lib/format'
import { airTime, useOnAir, weekdayOf, WEEKDAYS } from '../lib/onair'
import { pins, togglePin } from '../lib/pins'
import { peek, prefetch, useQuery } from '../lib/query'
import { push } from '../lib/router'
import { me, session } from '../lib/session'
import { settings } from '../lib/settings'
import type { Collected, SubjectType } from '../lib/types'
import { IconButton, List, LogoHeader, Status } from '../ui/common'
import { EpisodeGrid } from '../ui/episode-grid'
import { Icon } from '../ui/icon'
import { columnWidth, Cover } from '../ui/image'
import { showLinks } from '../ui/links'
import { editAirTime } from '../ui/air-time'
import { manage } from '../ui/manage'
import { openOverlay, Sheet, showMenu, toast, toastError } from '../ui/overlay'
import { Pager } from '../ui/pager'
import { ActiveContext, Scroll } from '../ui/scroll'
import { saveFile, share } from '../ui/share'
import { MENU } from './menu'

const DAY = 24 * 60 * 60 * 1000

const MARKS_TTL = 6 * 60 * 60 * 1000

const hasEpisodes = ({ subject: { type } }: Collected) => type === 2 || type === 6

export function Home() {
  const shortcut = MENU.find(({ key }) => key === settings.value.homeShortcut)
  return (
    <>
      <LogoHeader
        left={<Notify />}
        right={
          <>
            {shortcut && (
              <IconButton name={shortcut.icon} label={shortcut.label} onClick={shortcut.open} />
            )}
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
  const { hasBook, hasReal, hasGame } = settings.value
  const queries: Record<number, ReturnType<typeof useDoing>> = {
    2: useDoing(2),
    1: useDoing(1, hasBook),
    6: useDoing(6, hasReal),
    4: useDoing(4, hasGame)
  }
  const types = ([2, hasBook && 1, hasReal && 6, hasGame && 4] as (SubjectType | false)[]).filter(
    (type): type is SubjectType => !!type
  )
  const refresh = () => Promise.all(types.map(type => queries[type].refresh()))

  return (
    <Pager key={types.join()} tabs={['全部', ...types.map(typeLabel)]}>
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
  const { homeSort, homeLayout, hasHomeFilter, isWatchedLast } = settings.value
  const pinned = pins.value
  const caughtUp = useCaughtUp(isWatchedLast ? items : [])

  const list = useMemo(() => {
    const text = keyword.trim().toLowerCase()
    const matched = text
      ? items.filter(({ subject }) =>
          `${subject.nameCN} ${subject.name}`.toLowerCase().includes(text)
        )
      : items
    const weekday = weekdayOf(Date.now())
    const timeOf = ({ subject }: Collected) => {
      const time = homeSort === 'airing' && onAir?.[subject.id]
      if (!time) return DAY * 8
      // 今天的在最前, 之后按距离下次放送的天数
      const start = new Date(time)
      const minutes = (start.getHours() * 60 + start.getMinutes()) * 60 * 1000
      return ((weekdayOf(time) - weekday + 7) % 7) * DAY + minutes
    }
    const groupOf = ({ subject: { id } }: Collected) => {
      const index = pinned.indexOf(id)
      return index >= 0 ? index - pinned.length : caughtUp.has(id) ? 1 : 0
    }
    return [...matched].sort(
      (a, b) => groupOf(a) - groupOf(b) || timeOf(a) - timeOf(b) || b.updatedAt - a.updatedAt
    )
  }, [items, keyword, homeSort, onAir, pinned, [...caughtUp].join()])

  return (
    <Scroll onRefresh={async () => status.refresh()}>
      {hasHomeFilter && (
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
      )}
      {homeLayout === 'grid' ? (
        <div class='grid home-grid'>
          <List key={keyword} items={list} initial={20} step={20}>
            {item => (
              <GridCard key={item.subject.id} item={item} airAt={onAir?.[item.subject.id]} />
            )}
          </List>
        </div>
      ) : (
        <List key={keyword} items={list} initial={8} step={8}>
          {item => <Card key={item.subject.id} item={item} airAt={onAir?.[item.subject.id]} />}
        </List>
      )}
      {!items.length && <Status {...status} />}
      {status.data !== undefined && !list.length && <div class='state'>没有正在进行的条目</div>}
    </Scroll>
  )
}

/** 已放送的章节全部看完的条目, 全部章节取得后才有结果 */
function useCaughtUp(items: Collected[]) {
  const ids = items.filter(hasEpisodes).map(({ subject }) => subject.id)
  const [loaded, setLoaded] = useState('')
  const key = [...ids].sort((a, b) => a - b).join()
  useEffect(() => {
    if (!key) return
    let isActive = true
    prefetch(ids, marksKey, fetchMarkedEpisodes, MARKS_TTL).then(() => isActive && setLoaded(key))
    return () => {
      isActive = false
    }
  }, [key])
  if (!key || loaded !== key) return new Set<number>()
  return new Set(
    ids.filter(id => {
      const marks = peek<MarkedEpisode[]>(marksKey(id))
      const next = nextEpisode(marks)
      return !!marks?.length && (!next || !isAired(next))
    })
  )
}

/** 放送时间, 默认只在当天显示 */
function airLabel(airAt?: number) {
  if (!airAt) return null
  const weekday = weekdayOf(airAt)
  if (weekday === weekdayOf(Date.now())) {
    return <span class='tag tag-main'>今天 {airTime(airAt)}</span>
  }
  if (!settings.value.isAirTimeAlways) return null
  return (
    <span class='tag'>
      {WEEKDAYS[weekday].replace('星期', '周')} {airTime(airAt)}
    </span>
  )
}

const GridCard = memo(({ item, airAt }: { item: Collected; airAt?: number }) => {
  const { subject, epStatus } = item
  const { isGridSquare, hasGridTitle } = settings.value
  const marks = hasEpisodes(item) ? peek<MarkedEpisode[]>(marksKey(subject.id)) : undefined
  const watched = marks ? watchedCount(marks) : Math.max(0, epStatus)
  return (
    <button
      class='grid-item'
      aria-label={titleOf(subject)}
      onClick={() =>
        openOverlay(close => (
          <Sheet onClose={close}>
            <div class='sheet-body sheet-card'>
              <SheetCard id={subject.id} airAt={airAt} />
            </div>
          </Sheet>
        ))
      }
    >
      <span class='grid-cover'>
        <Cover src={subject.cover} width={columnWidth(4)} ratio={isGridSquare ? 1 : 1.4} />
        {pins.value.includes(subject.id) && <Icon name='pin' size={16} class='grid-pin' />}
        {subject.type !== 4 && (
          <span class='grid-progress'>
            {watched} / {subject.eps || '?'}
          </span>
        )}
      </span>
      {hasGridTitle && <span class='clamp-2'>{titleOf(subject)}</span>}
      {airAt !== undefined && airLabel(airAt)}
    </button>
  )
})

function SheetCard({ id, airAt }: { id: number; airAt?: number }) {
  const last = useRef<Collected | undefined>(undefined)
  last.current = findDoing(id) || last.current
  return last.current ? <Card item={last.current} airAt={airAt} isExpanded /> : null
}

interface CardProps {
  item: Collected
  airAt?: number
  isExpanded?: boolean
}

const Card = memo(({ item, airAt, isExpanded = false }: CardProps) => {
  const { subject } = item
  const [isOpen, setIsOpen] = useState(isExpanded)
  const [isVisible, setIsVisible] = useState(isExpanded)
  const card = useRef<HTMLElement>(null)
  const isEpisodic = hasEpisodes(item)
  const { isHomeCompact } = settings.value
  const marks = useQuery(marksKey(subject.id), () => fetchMarkedEpisodes(subject.id), {
    ttl: MARKS_TTL,
    enabled: isEpisodic && isVisible
  })
  const next = nextEpisode(marks.data)
  const epStatus = isEpisodic && marks.data ? watchedCount(marks.data) : Math.max(0, item.epStatus)
  const volStatus = Math.max(0, item.volStatus)
  const title = titleOf(subject)
  const isPinned = pins.value.includes(subject.id)

  useEffect(() => {
    if (!isEpisodic || isExpanded) return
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

  const total = isEpisodic
    ? marks.data?.filter(({ episode }) => episode.type === 0).length || subject.eps
    : subject.eps

  const openManage = () =>
    manage({ id: subject.id, type: subject.type, title, tags: subject.tags, interest: item })

  const addToCalendar = async () => {
    const list = marks.data || (await fetchMarkedEpisodes(subject.id))
    const url = calendarUrl(title, list, airAt)
    if (!url) {
      toast('没有尚未放送的章节')
      return
    }
    const file = await (await fetch(url)).text()
    showMenu(
      [
        {
          label: '在日历中打开',
          icon: 'calendar',
          onSelect: () => window.open(url, '_blank')
        },
        {
          label: '保存日历文件',
          icon: 'save',
          onSelect: () => saveFile(file, `${title}.ics`, 'text/calendar').catch(toastError)
        }
      ],
      '添加尚未放送的章节'
    )
  }

  const openMenu = () =>
    showMenu(
      [
        {
          label: isPinned ? '取消置顶' : '置顶',
          icon: isPinned ? 'pin' : 'pin-outline',
          onSelect: () => toast(togglePin(subject.id) ? '已置顶' : '已取消置顶')
        },
        { label: '播放与跳转', icon: 'play', onSelect: () => showLinks(subject) },
        isEpisodic && {
          label: '添加到日历',
          icon: 'calendar',
          onSelect: () => addToCalendar().catch(toastError)
        },
        isEpisodic && {
          label: '设置放送时间',
          icon: 'clock',
          onSelect: () => editAirTime(subject.id, title, airAt)
        },
        {
          label: '分享',
          icon: 'share',
          onSelect: () => share(title, `https://bgm.tv/subject/${subject.id}`)
        }
      ],
      title
    )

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
    <article ref={card} class='card' data-compact={isHomeCompact}>
      <div
        class='row card-main'
        onClick={() => push('Subject', { id: subject.id, title, cover: subject.cover })}
      >
        <Cover src={subject.cover} width={isHomeCompact ? 56 : 80} />
        <div class='item-body'>
          <div class='row gap'>
            <h3 class={`title grow ${isHomeCompact ? 'clamp-1' : 'clamp-2'}`}>
              {isPinned && <Icon name='pin' size={14} class='card-pin' />}
              {title}
            </h3>
            {airLabel(airAt)}
          </div>
          <div class='sub small card-info'>
            {subject.type === 4
              ? [subject.date, typeLabel(4)].filter(Boolean).join(' · ')
              : typeLabel(subject.type)}
            {item.rate ? ` · 我的评分 ${item.rate}` : ''}
          </div>
          <div class='card-actions' onClick={event => event.stopPropagation()}>
            {isEpisodic && (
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
            <button class='card-next' aria-label='更多操作' onClick={openMenu}>
              <Icon name='more-vertical' size={22} />
            </button>
          </div>
          {(isEpisodic || (subject.type === 1 && total > 0)) && (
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
