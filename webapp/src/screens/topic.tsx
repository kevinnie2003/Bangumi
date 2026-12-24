/** 帖子、章节讨论、角色人物讨论、日志 */
import { memo } from 'preact/compat'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { fetchThread, submitReply, type LikeKind, type ReplyTarget } from '../lib/api'
import { isTextBlocked, isUserBlocked, nameOf, toggleUserBlock } from '../lib/blocks'
import { isBookmarked, toggleBookmark } from '../lib/bookmarks'
import { decode, formatDate, timeAgo } from '../lib/format'
import { mutate, useQuery } from '../lib/query'
import { push } from '../lib/router'
import { me } from '../lib/session'
import { settings } from '../lib/settings'
import type { Reaction, Reply, ReplyBase, Thread, TopicKind } from '../lib/types'
import { recordVisit, visitOf } from '../lib/visits'
import { BBCode, toPlain } from '../ui/bbcode'
import { Collapsible, Header, IconButton, List, Reactions, Status } from '../ui/common'
import { compose } from '../ui/composer'
import { Icon } from '../ui/icon'
import { Avatar, Cover } from '../ui/image'
import { openSubject, openUser, UserAge } from '../ui/items'
import { react } from '../ui/likes'
import { showMenu, toast } from '../ui/overlay'
import { Scroll } from '../ui/scroll'
import { copy, share } from '../ui/share'
import { isForeign, showTranslation } from '../ui/translate'
import { useReady } from '../ui/stack'

type Filter = 'all' | 'reversed' | 'author' | 'mine' | 'friends'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: '按时间顺序' },
  { value: 'reversed', label: '最新回复在前' },
  { value: 'author', label: '只看楼主' },
  { value: 'mine', label: '只看我的' },
  { value: 'friends', label: '只看好友' }
]

const LIKE_KINDS: Partial<Record<TopicKind, LikeKind>> = {
  group: 'group',
  subject: 'subject',
  ep: 'ep'
}

const URLS: Record<TopicKind, string> = {
  group: 'group/topic',
  subject: 'subject/topic',
  ep: 'ep',
  character: 'character',
  person: 'person',
  blog: 'blog'
}

/** 默认显示的楼中楼数量 */
const NESTED_LIMIT = 6

interface Props {
  kind: TopicKind
  id: number
  title?: string
  postId?: number
}

interface Floor extends Reply {
  floor: number
}

const threadKey = (kind: TopicKind, id: number) => `thread|${kind}|${id}`

const countOf = (replies: Reply[]) =>
  replies.reduce((sum, reply) => sum + 1 + reply.replies.length, 0)

export function Topic({ kind, id, title, postId }: Props) {
  const query = useQuery(threadKey(kind, id), () => fetchThread(kind, id), { ttl: 30 * 1000 })
  const { data } = query
  const isReady = useReady()
  const scroller = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [target, setTarget] = useState(postId)
  const [visit] = useState(() => visitOf(kind, id))

  useEffect(() => {
    if (data) recordVisit(kind, id, countOf(data.replies), decode(data.title))
  }, [data])

  const floors = useMemo(() => {
    if (!data) return []
    const first = data.mainId ? 2 : 1
    const list: Floor[] = data.replies.map((reply, index) => ({ ...reply, floor: first + index }))
    const isBy = (test: (item: ReplyBase) => boolean) => (floor: Floor) =>
      test(floor) || floor.replies.some(test)
    if (filter === 'reversed') return list.reverse()
    if (filter === 'author') return list.filter(isBy(item => item.creatorID === data.author?.id))
    if (filter === 'mine') return list.filter(isBy(item => item.creatorID === me.value?.id))
    if (filter === 'friends') return list.filter(isBy(item => !!item.creator?.isFriend))
    return list
  }, [data, filter])

  const targetIndex = target
    ? floors.findIndex(
        item => item.id === target || item.replies.some(reply => reply.id === target)
      )
    : -1

  // 目标楼层渲染后滚动到对应位置
  useLayoutEffect(() => {
    if (!isReady || targetIndex < 0) return
    const scroll = () => {
      const element = scroller.current!.querySelector(`[data-post='${target}']`)
      element?.scrollIntoView({ block: 'center' })
      return element
    }
    const element = scroll()
    // 图片加载前后高度不同, 稍后再校正一次
    const timer = setTimeout(scroll, 300)
    element?.animate([{ background: 'var(--main-light)' }, { background: 'transparent' }], 2000)
    return () => clearTimeout(timer)
  }, [isReady, targetIndex, target])

  const reply = useCallback(
    (replyTarget?: ReplyTarget) => {
      const name = replyTarget?.reply.creator && decode(replyTarget.reply.creator.nickname)
      compose({
        title: name ? `回复 ${name}` : '回复',
        placeholder: replyTarget ? toPlain(replyTarget.reply.content).slice(0, 60) : '说点什么',
        draftKey: `${kind}|${id}|${replyTarget?.reply.id || ''}`,
        onSubmit: async content => {
          await submitReply(kind, id, content, replyTarget)
          toast('回复成功')
          await query.refresh()
        }
      })
    },
    [kind, id]
  )

  const like = useCallback(
    (item: { id: number; reactions?: Reaction[] }, value?: number) =>
      react(
        {
          kind: LIKE_KINDS[kind]!,
          mainId: id,
          id: item.id,
          reactions: item.reactions,
          update: reactions =>
            mutate<Thread>(threadKey(kind, id), thread =>
              updateReactions(thread, item.id, reactions)
            )
        },
        value
      ),
    [kind, id]
  )

  const url = `https://bgm.tv/${URLS[kind]}/${id}`
  const isSaved = isBookmarked(kind, id)

  const toggleSaved = () => {
    const note = data?.parent ? decode(data.parent.title) : ''
    toast(toggleBookmark({ kind, id, title: heading || '', note }) ? '已收藏' : '已取消收藏')
  }

  const openMenu = () => {
    showMenu([
      ...FILTERS.map(item => ({
        label: item.label,
        isActive: item.value === filter,
        onSelect: () => {
          setTarget(undefined)
          setFilter(item.value)
        }
      })),
      !!data?.content &&
        isForeign(data.content) && {
          label: '翻译',
          icon: 'translate' as const,
          onSelect: () => showTranslation(toPlain(data.content))
        },
      { label: '分享', icon: 'share' as const, onSelect: () => share(heading || '', url) },
      { label: '复制链接', icon: 'link' as const, onSelect: () => copy(url) },
      {
        label: '在浏览器中打开',
        icon: 'external' as const,
        onSelect: () => window.open(url, '_blank', 'noopener')
      }
    ])
  }

  const canLike = !!LIKE_KINDS[kind] && settings.value.hasReactions
  const heading = data ? decode(data.title) : title
  const lastFloor = floors[floors.length - 1]

  return (
    <div class='screen'>
      <Header
        title={<span>{heading}</span>}
        right={
          <>
            <IconButton
              name={isSaved ? 'bookmark' : 'bookmark-outline'}
              label={isSaved ? '取消收藏' : '收藏'}
              onClick={toggleSaved}
            />
            <IconButton name='more' label='更多' onClick={openMenu} />
          </>
        }
      />
      <Scroll scrollRef={scroller} onRefresh={query.refresh} class='topic'>
        <h2 class='topic-title'>
          {heading}
          {data && data.replies.length > 0 && (
            <span class='replies'> +{countOf(data.replies)}</span>
          )}
        </h2>
        {data && isReady ? (
          <>
            <TopicParent thread={data} />
            {data.author && (
              <div class='row gap topic-author' onClick={() => openUser(data.author)}>
                <Avatar src={data.author.avatar.medium} size={38} />
                <div class='grow'>
                  <div class='bold clamp-1'>{nameOf(data.author)}</div>
                  <div class='sub small clamp-1'>
                    {[
                      data.createdAt && formatDate(data.createdAt, true),
                      data.author.sign && decode(data.author.sign)
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
              </div>
            )}
            {data.content && (
              <div class='text topic-content' data-post={data.mainId}>
                {data.author ? (
                  <BBCode>{data.content}</BBCode>
                ) : (
                  <Collapsible>
                    <BBCode>{data.content}</BBCode>
                  </Collapsible>
                )}
                {data.mainId && canLike && (
                  <Reactions
                    list={data.mainReactions}
                    userId={me.value?.id}
                    onSelect={value =>
                      like({ id: data.mainId!, reactions: data.mainReactions }, value)
                    }
                  />
                )}
                {data.mainId && canLike && (
                  <button
                    class='comment-like topic-like'
                    aria-label='贴贴'
                    onClick={() => like({ id: data.mainId!, reactions: data.mainReactions })}
                  >
                    <Icon name='heart-outline' size={18} />
                  </button>
                )}
              </div>
            )}
            <div class='topic-divider'>
              {data.replies.length ? `${countOf(data.replies)} 条回复` : '还没有回复'}
            </div>
            <List key={filter} items={floors} initial={Math.max(6, targetIndex + 4)} step={10}>
              {item => (
                <FloorItem
                  key={item.id}
                  item={item}
                  authorId={data.author?.id}
                  since={visit?.time}
                  targetId={target}
                  onReply={reply}
                  onLike={canLike ? like : undefined}
                />
              )}
            </List>
          </>
        ) : (
          <Status {...query} data={undefined} />
        )}
      </Scroll>
      <div class='topic-bar'>
        <button class='topic-input' onClick={() => reply()}>
          <Icon name='pencil' size={16} /> 说点什么
        </button>
        <button
          class='icon-button'
          aria-label='回到顶部'
          onClick={() => {
            setTarget(undefined)
            scroller.current!.scrollTo({ top: 0, behavior: 'smooth' })
          }}
        >
          <Icon name='up' />
        </button>
        <button
          class='icon-button'
          aria-label='最后一楼'
          onClick={() => {
            setTarget(undefined)
            requestAnimationFrame(() => setTarget(lastFloor?.id))
          }}
        >
          <Icon name='down' />
        </button>
      </div>
    </div>
  )
}

function updateReactions(thread: Thread, id: number, reactions: Reaction[]): Thread {
  if (id === thread.mainId) return { ...thread, mainReactions: reactions }
  return {
    ...thread,
    replies: thread.replies.map(floor =>
      floor.id === id
        ? { ...floor, reactions }
        : floor.replies.some(item => item.id === id)
        ? {
            ...floor,
            replies: floor.replies.map(item => (item.id === id ? { ...item, reactions } : item))
          }
        : floor
    )
  }
}

function TopicParent({
  thread: { parent, kind, id, title, episode, createdAt, author }
}: {
  thread: Thread
}) {
  if (!parent) return null
  const open = () => {
    if (parent.group) push('Group', { name: parent.group.name, title: decode(parent.group.title) })
    else if (parent.subject) openSubject(parent.subject)
    else if (kind === 'character' || kind === 'person')
      push('Mono', { kind, id, title, cover: parent.image })
  }
  return (
    <div class='row gap topic-parent'>
      <button class='pill' onClick={open}>
        {parent.image && (
          <Cover src={parent.image} width={20} ratio={1} class='topic-parent-image' />
        )}
        {decode(parent.title)}
      </button>
      <span class='sub small'>
        {episode && [episode.airdate, episode.duration].filter(Boolean).join(' · ')}
        {!author && createdAt ? formatDate(createdAt, true) : ''}
        {parent.blogTags?.join(' ')}
      </span>
    </div>
  )
}

interface FloorItemProps {
  item: Floor
  authorId?: number
  /** 上次查看的时间, 之后的回复标为新 */
  since?: number
  targetId?: number
  onReply: (target: ReplyTarget) => void
  onLike?: (item: ReplyBase, value?: number) => void
}

const FloorItem = memo(({ item, authorId, since, targetId, onReply, onLike }: FloorItemProps) => {
  const hasTarget = item.replies.some(reply => reply.id === targetId)
  const [isExpanded, setIsExpanded] = useState(hasTarget)
  const isAll = isExpanded || hasTarget || item.replies.length <= NESTED_LIMIT + 2
  const nested = isAll ? item.replies : item.replies.slice(0, NESTED_LIMIT)
  const shared = { authorId, since, onLike }

  return (
    <div class='floor'>
      <Post
        {...shared}
        post={item}
        label={`#${item.floor}`}
        onReply={() => onReply({ floor: item, reply: item })}
      />
      {nested.length > 0 && (
        <div class='floor-nested'>
          {nested.map((reply, index) => (
            <Post
              key={reply.id}
              {...shared}
              post={reply}
              label={`${item.floor}-${index + 1}`}
              isNested
              onReply={() => onReply({ floor: item, reply })}
            />
          ))}
          {!isAll && (
            <button class='floor-more' onClick={() => setIsExpanded(true)}>
              展开其余 {item.replies.length - NESTED_LIMIT} 条回复
            </button>
          )}
        </div>
      )}
    </div>
  )
})

interface PostProps {
  post: ReplyBase
  label: string
  isNested?: boolean
  authorId?: number
  since?: number
  onReply: () => void
  onLike?: (item: ReplyBase, value?: number) => void
}

function Post({ post, label, isNested, authorId, since, onReply, onLike }: PostProps) {
  const { id, creator, creatorID, createdAt, content, state, reactions } = post
  const isDeleted = state === 6 || state === 7
  const [isRevealed, setIsRevealed] = useState(false)
  const isBlocked = !isRevealed && (isUserBlocked(creator) || isTextBlocked(content))

  const openMenu = () =>
    showMenu(
      [
        { label: '回复', icon: 'reply', onSelect: onReply },
        { label: '复制文字', icon: 'link', onSelect: () => copy(toPlain(content)) },
        isForeign(content) && {
          label: '翻译',
          icon: 'translate',
          onSelect: () => showTranslation(toPlain(content))
        },
        !!creator && {
          label: `屏蔽 ${decode(creator.nickname)}`,
          icon: 'block',
          onSelect: () => {
            toggleUserBlock({ username: creator.username, nickname: decode(creator.nickname) })
            toast('已屏蔽, 可在设置中取消')
          }
        }
      ],
      label
    )

  if (isBlocked) {
    return (
      <button class='post post-blocked' data-post={id} onClick={() => setIsRevealed(true)}>
        已屏蔽 {label}, 点按显示
      </button>
    )
  }
  return (
    <div class='post' data-post={id}>
      <span onClick={() => openUser(creator)}>
        <Avatar src={creator?.avatar.medium} size={isNested ? 28 : 36} />
      </span>
      <div class='item-body'>
        <div class='row post-head'>
          <span class='bold small clamp-1' onClick={() => openUser(creator)}>
            {creator ? nameOf(creator) : creatorID}
          </span>
          {creatorID === authorId && <span class='tag tag-main'>楼主</span>}
          {creator?.isFriend && <span class='tag'>好友</span>}
          {since !== undefined && createdAt > since && creatorID !== me.value?.id && (
            <span class='dot' />
          )}
          <span class='grow' />
          <span class='sub small nowrap'>
            {timeAgo(createdAt)}
            <UserAge joinedAt={creator?.joinedAt} /> {label}
          </span>
        </div>
        {isDeleted ? <p class='sub small'>内容已被删除</p> : <BBCode>{content}</BBCode>}
        {onLike && (
          <Reactions
            list={reactions}
            userId={me.value?.id}
            onSelect={value => onLike(post, value)}
          />
        )}
        {!isDeleted && (
          <div class='post-actions'>
            {onLike && (
              <button aria-label='贴贴' onClick={() => onLike(post)}>
                <Icon name='heart-outline' size={16} />
              </button>
            )}
            <button aria-label={`回复 ${label}`} onClick={onReply}>
              <Icon name='reply' size={18} />
            </button>
            <button aria-label={`更多 ${label}`} onClick={openMenu}>
              <Icon name='more' size={18} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
