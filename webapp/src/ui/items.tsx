/** 各页面共用的列表项 */
import type { ComponentChildren } from 'preact'
import { memo } from 'preact/compat'
import {
  compact,
  decode,
  formatDate,
  statusLabel,
  timeAgo,
  titleOf,
  typeLabel
} from '../lib/format'
import {
  isGroupBlocked,
  isSubjectHidden,
  isTextBlocked,
  isUserBlocked,
  nameOf
} from '../lib/blocks'
import { push } from '../lib/router'
import { settings } from '../lib/settings'
import type {
  SlimBlog,
  SlimGroup,
  SlimIndex,
  SlimMono,
  SlimSubject,
  SubjectComment,
  SubjectType,
  Topic,
  User
} from '../lib/types'
import { visitOf } from '../lib/visits'
import { BBCode, toPlain } from './bbcode'
import { Reactions, Score, Stars, Title } from './common'
import { Icon } from './icon'
import { Avatar, Cover } from './image'
import { me } from '../lib/session'

const coverRatio = (type: SubjectType) => (type === 3 ? 1 : 1.4)

export const openSubject = (subject: SlimSubject) =>
  push('Subject', { id: subject.id, title: titleOf(subject), cover: subject.images?.common })

export const openUser = (user?: User) =>
  user &&
  push('User', {
    username: user.username,
    nickname: decode(user.nickname),
    avatar: user.avatar.large
  })

export const SubjectItem = memo(
  ({
    subject,
    note,
    before
  }: {
    subject: SlimSubject
    note?: ComponentChildren
    before?: ComponentChildren
  }) =>
    isSubjectHidden(subject) ? null : (
      <div class='item item-subject' onClick={() => openSubject(subject)}>
        {before}
        <Cover src={subject.images?.common} width={84} ratio={coverRatio(subject.type)} />
        <div class='item-body'>
          <Title item={subject} class='clamp-2' />
          <p class='small clamp-3 item-info'>{decode(subject.info || '')}</p>
          <div class='item-foot'>
            <Score {...subject.rating} />
            <span class='grow' />
            {note}
            {subject.interest && (
              <span class='tag tag-main'>{statusLabel(subject.interest.type, subject.type)}</span>
            )}
          </div>
        </div>
      </div>
    )
)

/** 横向列表中的封面 */
export const SubjectCard = ({
  subject,
  note,
  width = 96
}: {
  subject: SlimSubject
  note?: ComponentChildren
  width?: number
}) =>
  isSubjectHidden(subject) ? null : (
    <button class='card-item' style={{ width }} onClick={() => openSubject(subject)}>
      <Cover src={subject.images?.common} width={width} ratio={coverRatio(subject.type)} />
      <span class='title clamp-2'>{titleOf(subject)}</span>
      <span class='sub'>
        {note ??
          (subject.rating.score > 0 && !settings.value.isScoreHidden
            ? subject.rating.score.toFixed(1)
            : typeLabel(subject.type))}
      </span>
    </button>
  )

export const openMono = (kind: 'character' | 'person', mono: SlimMono) =>
  push('Mono', { kind, id: mono.id, title: titleOf(mono), cover: mono.images?.large })

export const MonoCard = ({
  kind,
  mono,
  note
}: {
  kind: 'character' | 'person'
  mono: SlimMono
  note?: ComponentChildren
}) => (
  <button class='card-item' style={{ width: 72 }} onClick={() => openMono(kind, mono)}>
    <Cover src={mono.images?.medium} width={72} ratio={1.2} />
    <span class='title clamp-2'>{titleOf(mono)}</span>
    <span class='sub clamp-2'>{note}</span>
  </button>
)

export const MonoItem = ({
  kind,
  mono,
  note,
  extra
}: {
  kind: 'character' | 'person'
  mono: SlimMono
  note?: ComponentChildren
  extra?: ComponentChildren
}) => (
  <div class='item' onClick={() => openMono(kind, mono)}>
    <Cover src={mono.images?.medium} width={52} ratio={1.2} />
    <div class='item-body'>
      <Title item={mono} />
      <p class='sub small clamp-2'>{note ?? mono.info}</p>
      {extra}
    </div>
    {mono.comment > 0 && <span class='replies'>+{mono.comment}</span>}
  </div>
)

export const TopicItem = memo(({ topic, hasAvatar }: { topic: Topic; hasAvatar?: boolean }) => {
  const { id, title, creator, replyCount, updatedAt, createdAt, group, subject } = topic
  const kind = subject || !group ? 'subject' : 'group'
  if (isUserBlocked(creator) || isGroupBlocked(group?.name) || isTextBlocked(title)) return null
  return (
    <div
      class='item'
      data-visited={!!visitOf(kind, id)}
      onClick={() => push('Topic', { kind, id, title: decode(title) })}
    >
      {hasAvatar && <Avatar src={creator?.avatar.medium} />}
      <div class='item-body'>
        <span class='title'>
          {decode(title)}
          {replyCount > 0 && <span class='replies'> +{replyCount}</span>}
        </span>
        <p class='sub small clamp-1'>
          {[
            timeAgo(updatedAt || createdAt),
            group && decode(group.title),
            subject && titleOf(subject),
            creator && nameOf(creator)
          ]
            .filter(Boolean)
            .join(' / ')}
        </p>
      </div>
    </div>
  )
})

/** 站点生成摘要时保留的图片文件名 */
const PHOTO_NAME = /\b[\da-f]{2}\/[\da-f]{2}\/\d+_\w+\.\w+/g

export const BlogItem = ({ blog, user }: { blog: SlimBlog; user?: User }) =>
  isUserBlocked(user) || isTextBlocked(blog.title) ? null : (
    <div
      class='item'
      onClick={() => push('Topic', { kind: 'blog', id: blog.id, title: decode(blog.title) })}
    >
      {user && <Avatar src={user.avatar.medium} />}
      <div class='item-body'>
        <span class='title'>
          {decode(blog.title)}
          {blog.replies > 0 && <span class='replies'> +{blog.replies}</span>}
        </span>
        <p class='sub small'>
          {[formatDate(blog.createdAt), user && nameOf(user)].filter(Boolean).join(' / ')}
        </p>
        <p class='small clamp-3'>{toPlain(blog.summary).replace(PHOTO_NAME, '')}</p>
      </div>
    </div>
  )

export const IndexItem = ({ index }: { index: SlimIndex }) => (
  <div class='item' onClick={() => push('Index', { id: index.id, title: decode(index.title) })}>
    <Avatar src={index.user?.avatar.medium} />
    <div class='item-body'>
      <span class='title'>
        {decode(index.title)} <span class='sub small'>({index.total})</span>
      </span>
      <p class='sub small'>
        {[index.user && decode(index.user.nickname), timeAgo(index.updatedAt)]
          .filter(Boolean)
          .join(' / ')}
      </p>
    </div>
  </div>
)

/** 注册至今的年数 */
export function UserAge({ joinedAt }: { joinedAt?: number }) {
  if (!settings.value.hasUserAge || !joinedAt) return null
  const years = (Date.now() / 1000 - joinedAt) / (365.25 * 24 * 60 * 60)
  return <> · 站龄 {years < 1 ? '不到 1' : Math.floor(years)} 年</>
}

export const UserItem = ({ user, note }: { user: User; note?: ComponentChildren }) => (
  <div class='item' onClick={() => openUser(user)}>
    <Avatar src={user.avatar.medium} />
    <div class='item-body'>
      <span class='title'>
        {nameOf(user)} <small>@{user.username}</small>
      </span>
      <p class='sub small clamp-1'>{note ?? decode(user.sign || '')}</p>
    </div>
  </div>
)

export const GroupItem = ({ group }: { group: SlimGroup }) => (
  <div class='item' onClick={() => push('Group', { name: group.name, title: decode(group.title) })}>
    <Avatar src={group.icon.large} size={48} />
    <div class='item-body'>
      <span class='title'>{decode(group.title)}</span>
      <p class='sub small'>{group.members} 位成员</p>
    </div>
  </div>
)

/** 用斜杠分隔的吐槽按行显示 */
const splitComment = (comment: string) =>
  settings.value.isCommentSplit ? comment.replace(/\s*(?<![:/])[/／](?!\/)\s*/g, '\n') : comment

interface CommentItemProps {
  item: SubjectComment
  subjectType: SubjectType
  onLike: (item: SubjectComment, value?: number) => void
}

export const CommentItem = memo(({ item, subjectType, onLike }: CommentItemProps) => {
  const { user, type, rate, comment, updatedAt, reactions } = item
  if (isUserBlocked(user) || isTextBlocked(comment)) return null
  return (
    <div class='item comment'>
      <span onClick={() => openUser(user)}>
        <Avatar src={user.avatar.medium} size={36} />
      </span>
      <div class='item-body'>
        <div class='row gap'>
          <span class='bold small clamp-1' onClick={() => openUser(user)}>
            {nameOf(user)}
          </span>
          {rate > 0 && <Stars score={rate} />}
          <span class='grow' />
          {settings.value.hasReactions && (
            <button class='comment-like' aria-label='贴贴' onClick={() => onLike(item)}>
              <Icon name='heart-outline' size={16} />
            </button>
          )}
        </div>
        <BBCode>{splitComment(comment)}</BBCode>
        <Reactions list={reactions} userId={me.value?.id} onSelect={value => onLike(item, value)} />
        <span class='sub small'>
          {statusLabel(type, subjectType)} · {timeAgo(updatedAt)}
          <UserAge joinedAt={user.joinedAt} />
        </span>
      </div>
    </div>
  )
})

export const Counts = ({ items }: { items: [label: string, value: number][] }) => (
  <div class='counts'>
    {items.map(([label, value]) => (
      <span key={label}>
        <strong>{compact(value)}</strong> {label}
      </span>
    ))}
  </div>
)
