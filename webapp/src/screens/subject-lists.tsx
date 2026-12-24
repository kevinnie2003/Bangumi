/** 条目的各种完整列表 */
import type { ComponentChildren } from 'preact'
import {
  fetchSubjectCharacters,
  fetchSubjectComments,
  fetchSubjectReviews,
  fetchSubjectStaff,
  fetchSubjectTopics
} from '../lib/api'
import { COLLECTION_TYPES, statusLabel, titleOf } from '../lib/format'
import { createTopic } from '../lib/community'
import { invalidate, peek, useInfinite, type InfiniteResult } from '../lib/query'
import { push } from '../lib/router'
import type { SubjectComment, SubjectHome } from '../lib/types'
import { Empty, Header, IconButton, List, Status } from '../ui/common'
import { compose } from '../ui/composer'
import { BlogItem, CommentItem, MonoItem, TopicItem } from '../ui/items'
import { react } from '../ui/likes'
import { Pager } from '../ui/pager'
import { Scroll } from '../ui/scroll'
import { Infobox, updateCommentReactions } from './subject'

interface Props {
  id: number
  title: string
}

/** 分页列表的通用结构 */
export function InfiniteList<T>({
  query,
  children,
  header,
  empty
}: {
  query: InfiniteResult<T>
  children: (item: T, index: number) => any
  header?: ComponentChildren
  empty?: string
}) {
  const { items } = query
  return (
    <Scroll onRefresh={query.refresh}>
      {header}
      {items ? (
        items.length ? (
          <List items={items} hasMore={!query.isEnd} onEnd={query.loadMore}>
            {children}
          </List>
        ) : (
          <Empty>{empty}</Empty>
        )
      ) : (
        <Status {...query} />
      )}
    </Scroll>
  )
}

export function Comments({ id, title }: Props) {
  const subjectType = peek<SubjectHome>(`subject|${id}`)?.subject.type || 2
  return (
    <div class='screen'>
      <Header title={<span>{title}</span>} />
      <Pager tabs={['全部', ...COLLECTION_TYPES.map(type => statusLabel(type, subjectType))]}>
        {index => <CommentList id={id} type={index} subjectType={subjectType} />}
      </Pager>
    </div>
  )
}

function CommentList({ id, type, subjectType }: { id: number; type: number; subjectType: any }) {
  const query = useInfinite<SubjectComment>(`comments|${id}|${type}`, offset =>
    fetchSubjectComments(id, offset, (type || undefined) as SubjectComment['type'])
  )
  return (
    <InfiniteList query={query} empty='还没有吐槽'>
      {item => (
        <CommentItem
          key={item.id}
          item={item}
          subjectType={subjectType}
          onLike={(target, value) =>
            react(
              {
                kind: 'comment',
                mainId: id,
                id: target.id,
                reactions: target.reactions,
                update: reactions => updateCommentReactions(id, target.id, reactions)
              },
              value
            )
          }
        />
      )}
    </InfiniteList>
  )
}

export function Characters({ id, title }: Props) {
  const query = useInfinite(
    `characters|${id}`,
    async offset => {
      const { data, total } = await fetchSubjectCharacters(id, offset)
      return { data: data.map(item => ({ ...item, id: item.character.id })), total }
    },
    { ttl: 60 * 60 * 1000 }
  )
  return (
    <div class='screen'>
      <Header title={<span>角色 · {title}</span>} />
      <InfiniteList query={query}>
        {({ character, casts, type }) => (
          <MonoItem
            key={character.id}
            kind='character'
            mono={character}
            note={[['', '主角', '配角', '客串'][type], character.info].filter(Boolean).join(' · ')}
            extra={
              casts.length > 0 && (
                <span class='small'>
                  CV {casts.map(({ person }) => titleOf(person)).join('、')}
                </span>
              )
            }
          />
        )}
      </InfiniteList>
    </div>
  )
}

export function Staff({ id, title }: Props) {
  const query = useInfinite(
    `staff|${id}`,
    async offset => {
      const { data, total } = await fetchSubjectStaff(id, offset)
      return { data: data.map(item => ({ ...item, id: item.staff.id })), total }
    },
    { ttl: 60 * 60 * 1000 }
  )
  return (
    <div class='screen'>
      <Header title={<span>制作人员 · {title}</span>} />
      <InfiniteList query={query}>
        {({ staff, positions }) => (
          <MonoItem
            key={staff.id}
            kind='person'
            mono={staff}
            note={positions.map(({ type }) => type.cn || type.jp).join('、')}
          />
        )}
      </InfiniteList>
    </div>
  )
}

export function Topics({ id, title }: Props) {
  const query = useInfinite(`topics|${id}`, offset => fetchSubjectTopics(id, offset))
  const post = () =>
    compose({
      title: `讨论 ${title}`,
      heading: '标题',
      placeholder: '内容',
      draftKey: `subject|${id}`,
      onSubmit: async (content, topicTitle) => {
        const topicId = await createTopic({ kind: 'subject', id }, topicTitle, content)
        invalidate(`topics|${id}`)
        push('Topic', { kind: 'subject', id: topicId, title: topicTitle })
      }
    })
  return (
    <div class='screen'>
      <Header
        title={<span>讨论 · {title}</span>}
        right={<IconButton name='pencil' label='发新帖' size={22} onClick={post} />}
      />
      <InfiniteList query={query}>
        {topic => <TopicItem key={topic.id} topic={topic} hasAvatar />}
      </InfiniteList>
    </div>
  )
}

export function Reviews({ id, title }: Props) {
  const query = useInfinite(`reviews|${id}`, offset => fetchSubjectReviews(id, offset))
  return (
    <div class='screen'>
      <Header title={<span>评论 · {title}</span>} />
      <InfiniteList query={query}>
        {({ user, entry }) => <BlogItem key={entry.id} blog={entry} user={user} />}
      </InfiniteList>
    </div>
  )
}

export function SubjectInfo({ id, title }: Props) {
  const infobox = peek<SubjectHome>(`subject|${id}`)?.subject.infobox || []
  return (
    <div class='screen'>
      <Header title={<span>{title}</span>} />
      <Scroll>
        <div class='text'>
          <Infobox items={infobox} />
        </div>
      </Scroll>
    </div>
  )
}
