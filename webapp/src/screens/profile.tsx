/** 时光机: 本人为底部标签页, 他人为单独页面 */
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { fetchAllCollections, fetchCollections, fetchUser } from '../lib/api'
import {
  COLLECTION_TYPES,
  decode,
  formatDate,
  statusLabel,
  SUBJECT_TYPES,
  titleOf,
  typeLabel
} from '../lib/format'
import { blocks, remarks, setRemark, toggleUserBlock } from '../lib/blocks'
import { setFriend, type UserListKind } from '../lib/community'
import { invalidate, mutate, useInfinite, useQuery } from '../lib/query'
import { openUrl, pop, push } from '../lib/router'
import { me, session } from '../lib/session'
import { setSetting, settings } from '../lib/settings'
import { persisted } from '../lib/store'
import type { Collected, CollectionType, SubjectType, UserDetail } from '../lib/types'
import { BBCode } from '../ui/bbcode'
import { Empty, IconButton, List, Status, Title } from '../ui/common'
import { Icon } from '../ui/icon'
import { Avatar, columnWidth, Cover, sized, viewImage } from '../ui/image'
import { Counts, UserAge } from '../ui/items'
import { requireLogin } from '../ui/composer'
import { confirm, openOverlay, Sheet, showMenu, toast, toastError } from '../ui/overlay'
import { Scroll, TabContext } from '../ui/scroll'
import { share } from '../ui/share'
import { writeMessage } from './messages'

interface Props {
  username?: string
  nickname?: string
  avatar?: string
}

type Sort = 'time' | 'rate' | 'date' | 'score'

const SORTS: { value: Sort; label: string }[] = [
  { value: 'time', label: '收藏时间' },
  { value: 'rate', label: '评分' },
  { value: 'date', label: '发行时间' },
  { value: 'score', label: '站内评分' }
]

const lastFilter = persisted<{ type: SubjectType; status: CollectionType }>('profile', {
  type: 2,
  status: 3
})

export function Profile({ username, nickname, avatar }: Props) {
  const own = me.value
  const name = username || own?.username
  if (!name) {
    return (
      <div class='state state-page'>
        <p>登录后查看自己的收藏</p>
        <button class='button button-main' onClick={() => push('Login')}>
          登录
        </button>
        <button class='button' onClick={() => push('Settings')}>
          设置
        </button>
      </div>
    )
  }
  return (
    <ProfileContent
      key={name}
      username={name}
      nickname={nickname || (username ? username : own!.nickname)}
      avatar={avatar || (username ? undefined : own!.avatar.large)}
    />
  )
}

function ProfileContent({
  username,
  nickname,
  avatar
}: Required<Pick<Props, 'username' | 'nickname'>> & Props) {
  const isTab = useContext(TabContext) !== null
  const [filter, setFilter] = useState(lastFilter.value)
  const [sort, setSort] = useState<Sort>('time')
  const [tag, setTag] = useState('')
  const [keyword, setKeyword] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const sticky = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const user = useQuery(`user|${username}`, () => fetchUser(username), { ttl: 10 * 60 * 1000 })

  const { type, status } = filter
  const isLocal = sort !== 'time' || !!tag || !!keyword

  const change = (next: Partial<typeof filter>) => {
    const direction = next.status ? Math.sign(next.status - status) : 0
    setFilter({ ...filter, ...next })
    if (isTab) lastFilter.value = { ...filter, ...next }
    setTag('')
    // 已滚动到列表中时, 新列表从头开始显示
    const top = panel.current!.offsetTop
    if (scroller.current!.scrollTop > top) scroller.current!.scrollTop = top
    if (direction) {
      panel.current!.querySelector('.profile-list')!.animate(
        [
          { transform: `translateX(${direction * 24}%)`, opacity: 0 },
          { transform: 'none', opacity: 1 }
        ],
        { duration: 260, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
      )
    }
  }

  useSwipe(panel, direction => {
    const next = status + direction
    if (next >= 1 && next <= 5) change({ status: next as CollectionType })
  })

  const page = useInfinite<Collected & { id?: number }>(
    `collections|${username}|${type}|${status}`,
    offset => fetchCollections(username, type, status, offset),
    { enabled: !isLocal, ttl: 2 * 60 * 1000, idOf: item => item.subject.id }
  )
  const all = useQuery(
    `all-collections|${username}|${type}|${status}`,
    () => fetchAllCollections(username, type, status),
    { enabled: isLocal, ttl: 10 * 60 * 1000 }
  )
  const source = isLocal ? all.data : page.items

  const tags = useMemo(() => {
    const counts = new Map<string, number>()
    all.data?.forEach(item =>
      item.tags.forEach(value => counts.set(value, (counts.get(value) || 0) + 1))
    )
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 60)
  }, [all.data])

  const items = useMemo(() => {
    if (!isLocal || !source) return source
    const text = (keyword || '').trim().toLowerCase()
    return source
      .filter(
        item =>
          (!tag || item.tags.includes(tag)) &&
          (!text || `${item.subject.nameCN} ${item.subject.name}`.toLowerCase().includes(text))
      )
      .sort((a, b) => {
        if (sort === 'rate') return b.rate - a.rate
        if (sort === 'date') return b.subject.date.localeCompare(a.subject.date)
        if (sort === 'score') return b.subject.score - a.subject.score
        return b.updatedAt - a.updatedAt
      })
  }, [source, isLocal, sort, tag, keyword])

  const counts = user.data?.stats.subject[type]

  return (
    <div class='screen'>
      <Scroll
        scrollRef={scroller}
        onRefresh={() => Promise.all([user.refresh(), isLocal ? all.refresh() : page.refresh()])}
      >
        <Hero
          username={username}
          nickname={user.data ? decode(user.data.nickname) : nickname}
          avatar={user.data?.avatar.large || avatar}
          user={user.data}
          isTab={isTab}
        />
        <div ref={panel} class='profile-panel'>
          <div ref={sticky} class='profile-tabs'>
            <button
              class='pill'
              data-active
              onClick={() =>
                showMenu(
                  SUBJECT_TYPES.map(item => ({
                    label: item.label,
                    isActive: item.type === type,
                    onSelect: () => change({ type: item.type })
                  })),
                  '类型'
                )
              }
            >
              {typeLabel(type)}
            </button>
            {COLLECTION_TYPES.map(value => (
              <button
                key={value}
                class='profile-tab'
                data-active={value === status}
                onClick={() => value !== status && change({ status: value })}
              >
                {statusLabel(value, type)}
                {!!counts?.[value] && <small>{counts[value]}</small>}
              </button>
            ))}
          </div>
          <div class='pills'>
            <button
              class='pill'
              data-active={sort !== 'time'}
              onClick={() =>
                showMenu(
                  SORTS.map(item => ({
                    label: item.label,
                    isActive: item.value === sort,
                    onSelect: () => setSort(item.value)
                  })),
                  '排序'
                )
              }
            >
              <Icon name='sort' size={16} /> {SORTS.find(item => item.value === sort)!.label}
            </button>
            <TagPill
              tag={tag}
              tags={tags}
              isLoading={isLocal && all.isLoading}
              onLoad={all.refresh}
              onChange={setTag}
            />
            <button
              class='pill'
              aria-label='搜索收藏'
              data-active={keyword !== null}
              onClick={() => setKeyword(keyword === null ? '' : null)}
            >
              <Icon name='search' size={16} />
            </button>
            <button
              class='pill'
              aria-label={settings.value.isGrid ? '列表' : '网格'}
              onClick={() => setSetting('isGrid', !settings.value.isGrid)}
            >
              <Icon name={settings.value.isGrid ? 'list' : 'grid'} size={16} />
            </button>
          </div>
          {keyword !== null && (
            <div class='profile-search'>
              <label class='search-field'>
                <Icon name='search' size={18} />
                <input
                  type='search'
                  enterkeyhint='search'
                  placeholder='在当前收藏中搜索'
                  value={keyword}
                  onInput={event => setKeyword(event.currentTarget.value)}
                />
              </label>
            </div>
          )}
          <div class='profile-list'>
            {items ? (
              items.length ? (
                <div
                  class={settings.value.isGrid ? 'grid' : ''}
                  style={{ '--columns': settings.value.gridColumns }}
                >
                  <List
                    key={`${type}|${status}|${sort}|${tag}|${keyword}`}
                    items={items}
                    initial={settings.value.isGrid ? 24 : 12}
                    step={24}
                    hasMore={!isLocal && !page.isEnd}
                    onEnd={isLocal ? undefined : page.loadMore}
                  >
                    {item =>
                      settings.value.isGrid ? (
                        <GridItem key={item.subject.id} item={item} />
                      ) : (
                        <CollectedItem key={item.subject.id} item={item} />
                      )
                    }
                  </List>
                </div>
              ) : (
                <Empty />
              )
            ) : (
              <Status {...(isLocal ? all : page)} />
            )}
          </div>
        </div>
      </Scroll>
    </div>
  )
}

interface TagPillProps {
  tag: string
  tags: [name: string, count: number][]
  isLoading: boolean
  onLoad: () => Promise<void>
  onChange: (tag: string) => void
}

function TagPill({ tag, tags, isLoading, onLoad, onChange }: TagPillProps) {
  const [isPending, setIsPending] = useState(false)
  const latest = useRef(tags)
  latest.current = tags

  const open = async () => {
    if (!latest.current.length) {
      setIsPending(true)
      await onLoad()
      // 等待标签按新数据重新统计
      await new Promise(resolve => setTimeout(resolve, 50))
      setIsPending(false)
    }
    showMenu(
      [
        { label: '全部标签', isActive: !tag, onSelect: () => onChange('') },
        ...latest.current.map(([name, count]) => ({
          label: (
            <>
              {name} <span class='sub small'>{count}</span>
            </>
          ),
          isActive: name === tag,
          onSelect: () => onChange(name)
        }))
      ],
      '标签'
    )
  }

  return (
    <button class='pill' data-active={!!tag} disabled={isPending} onClick={open}>
      {isPending || isLoading ? (
        <span class='spinner spinner-small' />
      ) : (
        <Icon name='tag' size={16} />
      )}
      {tag || '标签'}
    </button>
  )
}

function openMenu(username: string, nickname: string, user?: UserDetail) {
  const url = `https://bgm.tv/user/${username}`
  const isBlocked = blocks.value.users.some(item => item.username === username)
  const isFriend = !!user?.isFriend

  const toggleFriend = async () => {
    if (!requireLogin()) return
    if (isFriend && !(await confirm(`与 ${nickname} 解除好友?`, '解除好友'))) return
    try {
      await setFriend(user!.id, !isFriend)
      mutate<UserDetail>(`user|${username}`, value => ({ ...value, isFriend: !isFriend }))
      invalidate(`friends|${me.value!.username}`)
      toast(isFriend ? '已解除好友' : '已加为好友')
    } catch (error) {
      toastError(error)
    }
  }

  showMenu(
    [
      user && {
        label: isFriend ? '解除好友' : '加为好友',
        icon: 'account',
        onSelect: toggleFriend
      },
      user && {
        label: '发短信',
        icon: 'mail',
        onSelect: () => writeMessage({ id: user.id, username, nickname })
      },
      { label: '设置备注', icon: 'pencil', onSelect: () => editRemark(username, nickname) },
      {
        label: isBlocked ? '取消屏蔽' : '屏蔽用户',
        icon: 'block',
        onSelect: () =>
          toast(toggleUserBlock({ username, nickname }) ? '已屏蔽 TA 的内容' : '已取消屏蔽')
      },
      { label: '分享', icon: 'share', onSelect: () => share(nickname, url) },
      {
        label: '在浏览器中打开',
        icon: 'external',
        onSelect: () => window.open(url, '_blank', 'noopener')
      }
    ],
    nickname
  )
}

const editRemark = (username: string, nickname: string) =>
  openOverlay(onClose => (
    <Sheet title={`${nickname} 的备注`} onClose={onClose}>
      {close => (
        <form
          class='sheet-body manage'
          onSubmit={event => {
            event.preventDefault()
            const { value } = event.currentTarget.elements.namedItem('remark') as HTMLInputElement
            setRemark(username, value.trim())
            close()
          }}
        >
          <input
            class='field'
            name='remark'
            data-follow-keyboard
            maxLength={20}
            placeholder='留空为清除'
            defaultValue={remarks.value[username] || ''}
          />
          <button class='button button-main button-wide' type='submit'>
            保存
          </button>
        </form>
      )}
    </Sheet>
  ))

interface HeroProps {
  username: string
  nickname: string
  avatar?: string
  user?: UserDetail
  isTab: boolean
}

function Hero({ username, nickname, avatar, user, isTab }: HeroProps) {
  const list = (kind: UserListKind) => () => push('UserList', { kind, username })
  const links: { label: string; count?: number; open: () => void }[] = [
    { label: '时间线', open: () => push('UserTimeline', { username, nickname }) },
    { label: '好友', count: user?.stats.friend, open: () => push('Friends', { username }) },
    { label: '小组', count: user?.stats.group, open: list('groups') },
    { label: '日志', count: user?.stats.blog, open: list('blogs') },
    { label: '目录', count: user?.stats.index.create, open: list('indexes') },
    { label: '角色', open: list('characters') },
    { label: '人物', open: list('persons') }
  ]
  return (
    <div class='profile-hero'>
      {avatar && (
        <div class='profile-backdrop'>
          <img src={sized(avatar, 100)} alt='' />
        </div>
      )}
      <div class='row profile-bar'>
        {isTab ? (
          <IconButton name='mail' label='短信' onClick={() => push('Messages')} />
        ) : (
          <IconButton name='back' label='返回' onClick={pop} />
        )}
        <span class='grow' />
        {isTab ? (
          <IconButton name='settings' label='设置' onClick={() => push('Settings')} />
        ) : (
          <IconButton name='more' label='更多' onClick={() => openMenu(username, nickname, user)} />
        )}
      </div>
      <button
        class='profile-avatar'
        aria-label='查看头像'
        onClick={() => avatar && viewImage(avatar)}
      >
        <Avatar src={avatar} size={84} class='avatar-round' />
      </button>
      <strong class='profile-name'>
        {nickname} <span>@{username}</span>
        {remarks.value[username] && <span> · {remarks.value[username]}</span>}
      </strong>
      {user && (
        <>
          {user.sign && <p class='profile-sign clamp-2'>{decode(user.sign)}</p>}
          <div class='hscroll profile-links'>
            {links.map(({ label, count, open }) => (
              <button key={label} class='pill' onClick={open}>
                {label} {count || ''}
              </button>
            ))}
          </div>
        </>
      )}
      {isTab && session.value.isExpired && (
        <button class='pill' onClick={() => push('Login')}>
          登录已过期, 重新登录
        </button>
      )}
      {!isTab && user && <About user={user} />}
    </div>
  )
}

function About({ user }: { user: UserDetail }) {
  const total = Object.values(user.stats.subject).flatMap(item => Object.values(item || {}))
  return (
    <div class='profile-about'>
      <Counts
        items={[
          ['收藏', total.reduce((sum, value) => sum + value, 0)],
          ['看过', user.stats.subject[2]?.[2] || 0]
        ]}
      />
      <p class='sub small'>
        {user.joinedAt ? `${formatDate(user.joinedAt)} 加入` : ''}
        <UserAge joinedAt={user.joinedAt} />
      </p>
      {user.networkServices.length > 0 && (
        <div class='tags center-items'>
          {user.networkServices.map(({ title, account, color, url }) => (
            <button
              key={title + account}
              class='service'
              onClick={() => url && openUrl(url + account)}
            >
              <b style={{ background: color }}>{title}</b> {account}
            </button>
          ))}
        </div>
      )}
      {user.bio && <BBCode>{user.bio}</BBCode>}
    </div>
  )
}

const CollectedItem = ({ item }: { item: Collected }) => {
  const { subject, rate, comment, tags, updatedAt, private: isPrivate } = item
  return (
    <div
      class='item item-subject'
      onClick={() =>
        push('Subject', { id: subject.id, title: titleOf(subject), cover: subject.cover })
      }
    >
      <Cover src={subject.cover} width={84} ratio={subject.type === 3 ? 1 : 1.4} />
      <div class='item-body'>
        <Title item={subject} class='clamp-2' />
        <p class='sub small'>
          {[
            subject.eps ? `${subject.eps}话` : '',
            subject.date,
            subject.score ? `${subject.score}分` : ''
          ]
            .filter(Boolean)
            .join(' / ')}
        </p>
        {comment && settings.value.commentLines > 0 && (
          <p
            class='small clamp-3 collected-comment'
            style={{ WebkitLineClamp: settings.value.commentLines }}
          >
            {decode(comment)}
          </p>
        )}
        <div class='item-foot'>
          {rate > 0 && <span class='tag tag-main'>★ {rate}</span>}
          <span class='nowrap'>{formatDate(updatedAt)}</span>
          {isPrivate && <Icon name='mask' size={14} />}
          <span class='clamp-1'>{tags.join(' ')}</span>
        </div>
      </div>
    </div>
  )
}

const GridItem = ({ item: { subject, rate } }: { item: Collected }) => (
  <button
    class='grid-item'
    onClick={() =>
      push('Subject', { id: subject.id, title: titleOf(subject), cover: subject.cover })
    }
  >
    <Cover
      src={subject.cover}
      width={columnWidth(settings.value.gridColumns)}
      ratio={subject.type === 3 ? 1 : 1.4}
    />
    <span class='clamp-2'>{titleOf(subject)}</span>
    {rate > 0 && <span class='main small'>★ {rate}</span>}
  </button>
)

const SWIPE_DISTANCE = 56

/** 左右滑动切换相邻状态, 从左边缘开始的滑动留给返回手势 */
function useSwipe(target: { current: HTMLElement | null }, onSwipe: (direction: 1 | -1) => void) {
  const handler = useRef(onSwipe)
  handler.current = onSwipe

  useEffect(() => {
    const element = target.current!
    let start: { x: number; y: number; time: number } | null = null
    const handleStart = (event: TouchEvent) => {
      const { clientX: x, clientY: y } = event.touches[0]
      const isScrollable = (event.target as Element).closest('.pills, .hscroll, input')
      start =
        event.touches.length > 1 || x < 24 || isScrollable ? null : { x, y, time: event.timeStamp }
    }
    const handleEnd = (event: TouchEvent) => {
      if (!start) return
      const { clientX, clientY } = event.changedTouches[0]
      const x = clientX - start.x
      const y = clientY - start.y
      const isQuick = event.timeStamp - start.time < 600
      start = null
      if (isQuick && Math.abs(x) > SWIPE_DISTANCE && Math.abs(x) > Math.abs(y) * 2) {
        handler.current(x < 0 ? 1 : -1)
      }
    }
    const handleCancel = () => (start = null)
    const passive = { passive: true }
    element.addEventListener('touchstart', handleStart, passive)
    element.addEventListener('touchend', handleEnd, passive)
    element.addEventListener('touchcancel', handleCancel, passive)
    return () => {
      element.removeEventListener('touchstart', handleStart)
      element.removeEventListener('touchend', handleEnd)
      element.removeEventListener('touchcancel', handleCancel)
    }
  }, [])
}
