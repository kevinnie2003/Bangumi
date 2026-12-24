/** 超展开 */
import { memo } from 'preact/compat'
import { useState } from 'preact/hooks'
import {
  fetchGroupTopics,
  fetchHotTopics,
  fetchRakuen,
  type GroupTopicMode,
  type RakuenType
} from '../lib/api'
import { isGroupBlocked, isTextBlocked, isUserBlocked, nameOf } from '../lib/blocks'
import { decode, timeAgo, titleOf } from '../lib/format'
import { useInfinite, useQuery } from '../lib/query'
import { push } from '../lib/router'
import { me } from '../lib/session'
import type { RakuenItem, Topic, TopicKind } from '../lib/types'
import { visitOf } from '../lib/visits'
import { Empty, IconButton, List, LogoHeader, Status } from '../ui/common'
import { Avatar } from '../ui/image'
import { TopicItem } from '../ui/items'
import { Pager } from '../ui/pager'
import { Scroll } from '../ui/scroll'
import { InfiniteList } from './subject-lists'

const TABS: { label: string; type: RakuenType | 'hot' }[] = [
  { label: '全部', type: 'all' },
  { label: '小组', type: 'group' },
  { label: '条目', type: 'subject' },
  { label: '章节', type: 'episode' },
  { label: '角色', type: 'character' },
  { label: '人物', type: 'person' },
  { label: '热门', type: 'hot' }
]

export function Rakuen() {
  return (
    <>
      <LogoHeader
        left={<IconButton name='mail' label='电波提醒' onClick={() => push('Notices')} />}
        right={
          <IconButton
            name='bookmark-outline'
            label='帖子收藏与历史'
            onClick={() => push('Bookmarks')}
          />
        }
      />
      <Pager tabs={TABS.map(tab => tab.label)} initial={1}>
        {index => {
          const { type } = TABS[index]
          return type === 'group' ? (
            <Groups />
          ) : type === 'hot' ? (
            <HotTopics />
          ) : (
            <RakuenList type={type} />
          )
        }}
      </Pager>
    </>
  )
}

const MODES: { label: string; mode: 'all' | 'joined' | 'created' | 'replied' }[] = [
  { label: '全部小组', mode: 'all' },
  { label: '已加入', mode: 'joined' },
  { label: '我发表的', mode: 'created' },
  { label: '我回复的', mode: 'replied' }
]

function Groups() {
  const [mode, setMode] = useState<GroupTopicMode>('all')
  return (
    <div class='column'>
      {me.value && (
        <div class='pills'>
          {MODES.map(item => (
            <button
              key={item.mode}
              class='pill'
              data-active={item.mode === mode}
              onClick={() => setMode(item.mode)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      {mode === 'all' || mode === 'joined' ? (
        <RakuenList key={mode} type={mode === 'all' ? 'group' : 'my_group'} />
      ) : (
        <MyTopics key={mode} mode={mode} />
      )}
    </div>
  )
}

function MyTopics({ mode }: { mode: GroupTopicMode }) {
  const query = useInfinite<Topic>(`my-topics|${mode}`, offset => fetchGroupTopics(mode, offset), {
    ttl: 60 * 1000
  })
  return (
    <InfiniteList query={query}>
      {(topic: Topic) => <TopicItem key={topic.id} topic={topic} hasAvatar />}
    </InfiniteList>
  )
}

function HotTopics() {
  const query = useInfinite<Topic>('hot-topics', fetchHotTopics, { ttl: 10 * 60 * 1000 })
  return (
    <InfiniteList query={query}>
      {(topic: Topic) => <TopicItem key={topic.id} topic={topic} hasAvatar />}
    </InfiniteList>
  )
}

function RakuenList({ type }: { type: RakuenType }) {
  const query = useQuery(`rakuen|${type}`, () => fetchRakuen(type), { ttl: 60 * 1000 })
  const items = query.data?.data
  return (
    <Scroll onRefresh={query.refresh}>
      {items &&
        (items.length ? (
          <List items={items} initial={14}>
            {item => <Row key={`${item.type}${item.id}`} item={item} />}
          </List>
        ) : (
          <Empty />
        ))}
      <Status {...query} />
    </Scroll>
  )
}

const KINDS: Record<RakuenItem['type'], TopicKind> = {
  group: 'group',
  subject: 'subject',
  episode: 'ep',
  character: 'character',
  person: 'person'
}

function describe(item: RakuenItem) {
  const { type, title, episode, subject, group, creator } = item
  switch (type) {
    case 'episode':
      return {
        id: episode?.id || item.id,
        title: episode ? `ep.${episode.sort} ${titleOf(episode)}` : decode(title || ''),
        count: episode?.comment || 0,
        image: subject?.images?.medium,
        notes: [subject && titleOf(subject)]
      }
    case 'character':
    case 'person':
      return {
        id: item.id,
        title: titleOf(item),
        count: item.comment || 0,
        image: item.images?.medium,
        notes: [type === 'character' ? '角色' : '人物']
      }
    default:
      return {
        id: item.id,
        title: decode(title || ''),
        count: item.replyCount || 0,
        image: creator?.avatar.medium,
        notes: [
          group ? decode(group.title) : subject && titleOf(subject),
          creator && nameOf(creator)
        ]
      }
  }
}

const Row = memo(({ item }: { item: RakuenItem }) => {
  const { id, title, count, image, notes } = describe(item)
  const isBlocked =
    isUserBlocked(item.creator) || isGroupBlocked(item.group?.name) || isTextBlocked(title)
  const kind = KINDS[item.type]
  const visit = visitOf(kind, id)
  const added = visit ? count - visit.replies : 0
  if (isBlocked) return null
  return (
    <div class='item' data-visited={!!visit} onClick={() => push('Topic', { kind, id, title })}>
      <Avatar src={image} />
      <div class='item-body'>
        <span class='title'>
          {title}
          {count > 0 && <span class='replies'> +{count}</span>}
          {added > 0 && <span class='tag tag-main replies-new'>{added} 新</span>}
        </span>
        <p class='sub small clamp-1'>
          {[timeAgo(item.updatedAt), ...notes].filter(Boolean).join(' / ')}
        </p>
      </div>
    </div>
  )
})
