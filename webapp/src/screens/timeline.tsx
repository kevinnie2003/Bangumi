/** 时间胶囊 */
import type { ComponentChildren } from 'preact'
import { memo } from 'preact/compat'
import { useCallback } from 'preact/hooks'
import { episodeLabel, fetchTimeline, fetchUserTimeline, submitSay } from '../lib/api'
import { isTextBlocked, isUserBlocked, nameOf } from '../lib/blocks'
import { dayLabel, decode, statusLabel, timeAgo, titleOf } from '../lib/format'
import { invalidate, mutate, useInfinite } from '../lib/query'
import { push } from '../lib/router'
import { me } from '../lib/session'
import { persisted } from '../lib/store'
import type {
  CollectionType,
  Page,
  Reaction,
  SlimSubject,
  SubjectType,
  TimelineItem,
  User
} from '../lib/types'
import { BBCode } from '../ui/bbcode'
import { Header, IconButton, LogoHeader, Reactions, Stars } from '../ui/common'
import { compose, requireLogin } from '../ui/composer'
import { Icon } from '../ui/icon'
import { Avatar, Cover } from '../ui/image'
import { openMono, openSubject, openUser } from '../ui/items'
import { react } from '../ui/likes'
import { showMenu, toast } from '../ui/overlay'
import { Pager } from '../ui/pager'
import { InfiniteList } from './subject-lists'

const TABS: { label: string; cat?: number }[] = [
  { label: '全部' },
  { label: '吐槽', cat: 5 },
  { label: '收藏', cat: 3 },
  { label: '进度', cat: 4 },
  { label: '日志', cat: 6 },
  { label: '人物', cat: 8 },
  { label: '目录', cat: 7 },
  { label: '好友', cat: 1 }
]

type Scope = 'all' | 'friends' | 'mine'

const SCOPES: { value: Scope; label: string }[] = [
  { value: 'friends', label: '好友' },
  { value: 'all', label: '全站' },
  { value: 'mine', label: '自己' }
]

const lastScope = persisted<Scope>('timeline-scope', 'friends')

export function Timeline() {
  const scope = me.value ? lastScope.value : 'all'

  const say = () =>
    compose({
      title: '新吐槽',
      placeholder: '想说点什么',
      draftKey: 'say',
      maxLength: 380,
      onSubmit: async content => {
        await submitSay(content)
        toast('已发送')
        invalidate('timeline|')
      }
    })

  return (
    <>
      <LogoHeader
        left={<IconButton name='mail' label='电波提醒' onClick={() => push('Notices')} />}
        right={<IconButton name='plus' label='新吐槽' onClick={say} />}
      />
      <Pager
        tabs={TABS.map(tab => tab.label)}
        before={
          <button
            class='pill'
            data-active
            onClick={() =>
              requireLogin() &&
              showMenu(
                SCOPES.map(item => ({
                  label: item.label,
                  isActive: item.value === scope,
                  onSelect: () => (lastScope.value = item.value)
                })),
                '范围'
              )
            }
          >
            {SCOPES.find(item => item.value === scope)!.label}
          </button>
        }
      >
        {index =>
          scope === 'mine' ? (
            <TimelineList key={scope} cat={TABS[index].cat} user={me.value!} />
          ) : (
            <TimelineList key={scope} cat={TABS[index].cat} mode={scope} />
          )
        }
      </Pager>
    </>
  )
}

export function UserTimeline({ username, nickname }: { username: string; nickname?: string }) {
  return (
    <div class='screen'>
      <Header title={<span>{nickname || username} 的时间线</span>} />
      <Pager tabs={TABS.map(tab => tab.label)}>
        {index => <TimelineList cat={TABS[index].cat} username={username} />}
      </Pager>
    </div>
  )
}

interface TimelineListProps {
  cat?: number
  mode?: 'all' | 'friends'
  /** 个人时间线 */
  username?: string
  user?: Pick<User, 'id' | 'username' | 'nickname' | 'avatar' | 'sign'>
}

function TimelineList({ cat, mode, username, user }: TimelineListProps) {
  const name = username || user?.username
  const key = ['timeline', name || mode, cat].join('|')
  const query = useInfinite<TimelineItem>(
    key,
    async (_offset, last): Promise<Page<TimelineItem>> => ({
      data: name
        ? await fetchUserTimeline(name, { cat, until: last?.id })
        : await fetchTimeline({ mode, cat, until: last?.id })
    }),
    { ttl: 60 * 1000 }
  )

  const handleLike = useCallback(
    (item: TimelineItem, value?: number) => react(likeTarget(item, key), value),
    [key]
  )

  return (
    <InfiniteList query={query}>
      {(item: TimelineItem, index: number) => {
        const day = dayLabel(item.createdAt)
        const isNewDay = !index || dayLabel(query.items![index - 1].createdAt) !== day
        return (
          <div key={item.id}>
            {isNewDay && <div class='day'>{day}</div>}
            {!isHidden(item) && <TimelineRow item={item} fallbackUser={user} onLike={handleLike} />}
          </div>
        )
      }}
    </InfiniteList>
  )
}

const isHidden = ({ user, memo: data }: TimelineItem) =>
  isUserBlocked(user) || isTextBlocked(data.status?.tsukkomi)

/** 吐槽与收藏短评可以贴贴 */
function likeTarget(item: TimelineItem, key: string) {
  const collectID = item.cat === 3 ? item.memo.subject?.[0]?.collectID : undefined
  return {
    kind: collectID ? ('comment' as const) : ('say' as const),
    mainId: collectID ? item.memo.subject![0].subject.id : item.uid,
    id: collectID || item.id,
    reactions: item.reactions,
    update: (reactions: Reaction[]) =>
      mutate<{ items: TimelineItem[] }>(key, data => ({
        ...data,
        items: data.items.map(row => (row.id === item.id ? { ...row, reactions } : row))
      }))
  }
}

const COLLECT_STATUS: Record<number, [CollectionType, SubjectType]> = {
  1: [1, 1],
  2: [1, 2],
  3: [1, 3],
  4: [1, 4],
  5: [2, 1],
  6: [2, 2],
  7: [2, 3],
  8: [2, 4],
  9: [3, 1],
  10: [3, 2],
  11: [3, 3],
  12: [3, 4],
  13: [4, 2],
  14: [5, 2]
}

const SubjectLink = ({ subject }: { subject: SlimSubject }) => (
  <a
    onClick={event => {
      event.stopPropagation()
      openSubject(subject)
    }}
  >
    {titleOf(subject)}
  </a>
)

interface Description {
  verb?: string
  content?: ComponentChildren
  comment?: string
  rate?: number
  subjects?: SlimSubject[]
  onOpen?: () => void
}

const EMPTY: Description = { verb: '更新了动态' }

function describe({ cat, type, memo: data, id, user }: TimelineItem): Description {
  if (cat === 1) {
    const { users, groups } = data.daily || {}
    if (users?.length) {
      return {
        verb: '添加了好友',
        content: users.map((item, index) => (
          <a
            key={item.id}
            onClick={event => {
              event.stopPropagation()
              openUser(item)
            }}
          >
            {index > 0 && '、'}
            {decode(item.nickname)}
          </a>
        ))
      }
    }
    if (groups?.length) {
      return {
        verb: type === 4 ? '创建了小组' : '加入了小组',
        content: groups.map((item, index) => (
          <a
            key={item.id}
            onClick={() => push('Group', { name: item.name, title: decode(item.title) })}
          >
            {index > 0 && '、'}
            {decode(item.title)}
          </a>
        ))
      }
    }
    return { verb: type === 1 ? '注册成为了 Bangumi 成员' : '更新了动态' }
  }
  if (cat === 2) {
    const subject = data.wiki?.subject
    return {
      verb: '添加了新条目',
      content: subject && <SubjectLink subject={subject} />,
      subjects: subject && [subject]
    }
  }
  if (cat === 3 && data.subject?.length) {
    const [status, fallback] = COLLECT_STATUS[type] || [3, 2]
    const [first] = data.subject
    const isSingle = data.subject.length === 1
    return {
      verb: statusLabel(status, first.subject.type || fallback),
      content: data.subject.map(({ subject }, index) => (
        <span key={subject.id}>
          {index > 0 && '、'}
          <SubjectLink subject={subject} />
        </span>
      )),
      comment: isSingle ? first.comment : undefined,
      rate: isSingle ? first.rate : undefined,
      subjects: data.subject.map(item => item.subject)
    }
  }
  if (cat === 4 && data.progress) {
    const { batch, single } = data.progress
    if (single) {
      const { episode, subject } = single
      return {
        verb: ['', '想看', '看过', '抛弃'][type] || '看过',
        content: (
          <>
            <b
              onClick={event => {
                event.stopPropagation()
                push('Topic', {
                  kind: 'ep',
                  id: episode.id,
                  title: `${episodeLabel(episode)} ${titleOf(episode)}`
                })
              }}
            >
              {episodeLabel(episode)} {titleOf(episode)}
            </b>{' '}
            <SubjectLink subject={subject} />
          </>
        ),
        subjects: [subject]
      }
    }
    if (batch) {
      const { subject, epsUpdate, epsTotal, volsUpdate, volsTotal } = batch
      const isBook = subject.type === 1
      const progress = [
        epsUpdate !== undefined &&
          `${epsUpdate}${epsTotal && epsTotal !== '??' ? ` / ${epsTotal}` : ''} 话`,
        volsUpdate !== undefined &&
          volsUpdate > 0 &&
          `${volsUpdate}${volsTotal && volsTotal !== '??' ? ` / ${volsTotal}` : ''} 卷`
      ].filter(Boolean)
      return {
        verb: isBook ? '读到' : '完成了',
        content: (
          <>
            <b>{progress.join(' ')}</b> <SubjectLink subject={subject} />
          </>
        ),
        subjects: [subject]
      }
    }
  }
  if (cat === 5 && data.status) {
    const { sign, tsukkomi, nickname } = data.status
    if (nickname)
      return { verb: '改名', content: `${decode(nickname.before)} → ${decode(nickname.after)}` }
    if (sign) return { verb: '更新了签名', comment: sign }
    return {
      comment: tsukkomi || '',
      onOpen: user && (() => push('Say', { id, username: user.username }))
    }
  }
  if (cat === 6 && data.blog) {
    const { blog } = data
    const onOpen = () => push('Topic', { kind: 'blog', id: blog.id, title: decode(blog.title) })
    return {
      verb: '发表了日志',
      content: <a onClick={onOpen}>{decode(blog.title)}</a>,
      comment: blog.summary,
      onOpen
    }
  }
  if (cat === 7 && data.index) {
    const { index } = data
    const onOpen = () => push('Index', { id: index.id, title: decode(index.title) })
    return {
      verb: type === 1 ? '收藏了目录' : '创建了目录',
      content: <a onClick={onOpen}>{decode(index.title)}</a>,
      onOpen
    }
  }
  if (cat === 8 && data.mono) {
    const { characters, persons } = data.mono
    const list = [
      ...characters.map(mono => ({ mono, kind: 'character' as const })),
      ...persons.map(mono => ({ mono, kind: 'person' as const }))
    ]
    return {
      verb: '收藏了',
      content: list.map(({ mono, kind }, index) => (
        <a key={kind + mono.id} onClick={() => openMono(kind, mono)}>
          {index > 0 && '、'}
          {titleOf(mono)}
        </a>
      ))
    }
  }
  return EMPTY
}

interface TimelineRowProps {
  item: TimelineItem
  fallbackUser?: TimelineListProps['user']
  onLike: (item: TimelineItem, value?: number) => void
}

export const TimelineRow = memo(({ item, fallbackUser, onLike }: TimelineRowProps) => {
  const user = item.user || fallbackUser
  const { verb, content, comment, rate, subjects = [], onOpen } = describe({ ...item, user })
  const isSay = item.cat === 5 && !!item.memo.status?.tsukkomi
  const canLike = isSay || (item.cat === 3 && !!comment)
  const [first] = subjects

  return (
    <div class='item timeline-item' onClick={onOpen}>
      {user && (
        <span
          onClick={event => {
            event.stopPropagation()
            openUser(user)
          }}
        >
          <Avatar src={user.avatar.medium} />
        </span>
      )}
      <div class='item-body'>
        <p>
          {user && <b>{nameOf(user)}</b>} {verb && <span class='sub'>{verb}</span>} {content}
        </p>
        {!!rate && <Stars score={rate} />}
        {comment && <BBCode class={isSay ? '' : 'timeline-comment'}>{comment}</BBCode>}
        {subjects.length > 1 && (
          <div class='hscroll timeline-covers'>
            {subjects.map(subject => (
              <span
                key={subject.id}
                onClick={event => {
                  event.stopPropagation()
                  openSubject(subject)
                }}
              >
                <Cover src={subject.images?.common} width={56} />
              </span>
            ))}
          </div>
        )}
        <Reactions
          list={item.reactions}
          userId={me.value?.id}
          onSelect={value => onLike(item, value)}
        />
        <div class='item-foot'>
          <span>
            {timeAgo(item.createdAt)}
            {item.source?.name && ` · ${item.source.name}`}
          </span>
          {isSay && item.replies > 0 && <span class='replies'>{item.replies} 条回复</span>}
          <span class='grow' />
          {canLike && (
            <button
              class='comment-like'
              aria-label='贴贴'
              onClick={event => {
                event.stopPropagation()
                onLike(item)
              }}
            >
              <Icon name='heart-outline' size={16} />
            </button>
          )}
        </div>
      </div>
      {subjects.length === 1 && (
        <span
          onClick={event => {
            event.stopPropagation()
            openSubject(first)
          }}
        >
          <Cover src={first.images?.common} width={64} ratio={first.type === 3 ? 1 : 1.4} />
        </span>
      )}
    </div>
  )
})
