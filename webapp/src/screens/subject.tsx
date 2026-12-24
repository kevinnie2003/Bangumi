/** 条目 */
import { Fragment, type VNode } from 'preact'
import { useCallback, useMemo, useRef, useState } from 'preact/hooks'
import { fetchEpisodes, fetchSubject, fetchSubjectComments, type MarkedEpisode } from '../lib/api'
import {
  fetchInterest,
  fetchMarkedEpisodes,
  findDoing,
  interestKey,
  marksKey,
  setBookProgress
} from '../lib/collect'
import {
  COLLECTION_TYPES,
  compact,
  decode,
  SCORE_LABELS,
  statusLabel,
  titleOf,
  typeLabel
} from '../lib/format'
import { mutate, useInfinite, useQuery } from '../lib/query'
import { openUrl, push } from '../lib/router'
import { me } from '../lib/session'
import { settings, subjectBlocks, type SubjectBlock } from '../lib/settings'
import type { Interest, Subject as SubjectData, SubjectComment, SubjectHome } from '../lib/types'
import { BBCode } from '../ui/bbcode'
import {
  Collapsible,
  Empty,
  Header,
  IconButton,
  List,
  Progressive,
  Section,
  Stars,
  Status
} from '../ui/common'
import { EpisodeGrid } from '../ui/episode-grid'
import { Icon } from '../ui/icon'
import { Cover, sized } from '../ui/image'
import { BlogItem, CommentItem, IndexItem, MonoCard, SubjectCard, TopicItem } from '../ui/items'
import { react } from '../ui/likes'
import { manage } from '../ui/manage'
import { showMenu, toastError } from '../ui/overlay'
import { LinkPills } from '../ui/links'
import { Scroll } from '../ui/scroll'
import { copy, share } from '../ui/share'
import { isForeign, showTranslation } from '../ui/translate'
import { useReady } from '../ui/stack'

import { FriendSection, PilgrimageSection, PreviewSection, showIndexMenu } from './subject-extras'

const homeKey = (id: number) => `subject|${id}`
const commentsKey = (id: number) => `comments|${id}|0`

export function Subject({ id, title, cover }: { id: number; title?: string; cover?: string }) {
  const home = useQuery(homeKey(id), () => fetchSubject(id), { ttl: 10 * 60 * 1000 })
  const interest = useQuery(interestKey(id), () => fetchInterest(id), {
    ttl: 60 * 1000,
    enabled: !!me.value
  })
  const screen = useRef<HTMLDivElement>(null)
  const isReady = useReady()
  const { data } = home
  const subject = data?.subject
  const name = subject ? titleOf(subject) : title || ''
  const image = subject?.images?.common || cover

  const openManage = () =>
    subject &&
    manage({
      id,
      type: subject.type,
      title: name,
      tags: subject.tags.slice(0, 20).map(tag => tag.name),
      interest: collected
    })

  // 收藏信息返回前先用在看列表中的
  const collected = interest.data === undefined ? findDoing(id) : interest.data
  const refresh = () => Promise.all([home.refresh(), interest.refresh()])

  return (
    <div ref={screen} class='screen'>
      <Header
        class='header-over'
        title={<span>{name}</span>}
        right={
          <IconButton
            name='more'
            label='更多'
            onClick={() =>
              showMenu([
                {
                  label: '谁在收藏',
                  icon: 'group',
                  onSelect: () => push('Collects', { id, title: name })
                },
                { label: '加入目录', icon: 'folder', onSelect: () => showIndexMenu(id) },
                {
                  label: '吐槽词云',
                  icon: 'cloud',
                  onSelect: () => push('Words', { source: 'subject', id, title: name })
                },
                {
                  label: '修订记录',
                  icon: 'history',
                  onSelect: () => push('Revisions', { id, title: name })
                },
                {
                  label: '编辑条目',
                  icon: 'wiki',
                  onSelect: () =>
                    window.open(`https://bgm.tv/subject/${id}/edit_detail`, '_blank', 'noopener')
                },
                {
                  label: '调整版块',
                  icon: 'sort',
                  onSelect: () => push('SubjectLayout')
                },
                {
                  label: '分享',
                  icon: 'share',
                  onSelect: () => share(name, `https://bgm.tv/subject/${id}`)
                },
                {
                  label: '复制链接',
                  icon: 'link',
                  onSelect: () => copy(`https://bgm.tv/subject/${id}`)
                },
                {
                  label: '在浏览器中打开',
                  icon: 'external',
                  onSelect: () => window.open(`https://bgm.tv/subject/${id}`, '_blank', 'noopener')
                }
              ])
            }
          />
        }
      />
      <Scroll
        onRefresh={refresh}
        onScroll={top =>
          screen.current!.style.setProperty(
            '--solid',
            String(Math.min(1, Math.max(0, (top - 60) / 60)))
          )
        }
      >
        <div class='subject-hero'>
          {image && (
            <div class='subject-backdrop'>
              <img src={sized(image, 100)} alt='' />
            </div>
          )}
          <Cover src={image} width={124} ratio={subject?.type === 3 ? 1 : 1.4} isZoomable isEager />
          <div class='item-body'>
            <h2 class='subject-title'>{name}</h2>
            {subject && (
              <>
                <p class='sub small clamp-2'>
                  {subject.name !== subject.nameCN && subject.nameCN ? decode(subject.name) : ''}
                </p>
                <p class='sub small'>
                  {[subject.platform?.typeCN || typeLabel(subject.type), subject.airtime.date]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <HeroScore subject={subject} />
              </>
            )}
          </div>
        </div>
        {subject && (
          <div class='subject-collect'>
            <CollectButton
              interest={collected}
              isPending={!collected && interest.isLoading && !!me.value}
              subject={subject}
              onClick={openManage}
            />
            {settings.value.hasCollectCount && (
              <p class='sub small' onClick={() => push('Collects', { id, title: name })}>
                {COLLECTION_TYPES.map(
                  type =>
                    `${compact(subject.collection[type] || 0)}${statusLabel(type, subject.type)}`
                ).join(' / ')}
              </p>
            )}
          </div>
        )}
        {data && isReady ? (
          <Body id={id} data={data} interest={collected} />
        ) : (
          <Status {...home} data={data && !isReady ? undefined : data} />
        )}
      </Scroll>
    </div>
  )
}

function HeroScore({ subject: { rating } }: { subject: SubjectData }) {
  if (settings.value.isScoreHidden || !rating.score) return null
  return (
    <div class='hero-score'>
      <strong>{rating.score.toFixed(1)}</strong>
      <span>
        <Stars score={rating.score} />
        <span class='sub small'>
          {SCORE_LABELS[Math.round(rating.score)]}
          {rating.rank ? ` · 第 ${rating.rank} 名` : ''}
        </span>
      </span>
    </div>
  )
}

const CollectButton = ({
  interest,
  isPending,
  subject,
  onClick
}: {
  interest?: Interest | null
  isPending: boolean
  subject: SubjectData
  onClick: () => void
}) => (
  <button class='collect' data-active={!!interest} onClick={onClick}>
    <span>{interest ? statusLabel(interest.type, subject.type) : isPending ? '···' : '收藏'}</span>
    {!!interest?.rate && (
      <span class='row collect-rate'>
        {SCORE_LABELS[interest.rate]} <Stars score={interest.rate} />
      </span>
    )}
  </button>
)

function Body({
  id,
  data,
  interest
}: {
  id: number
  data: SubjectHome
  interest?: Interest | null
}) {
  const { subject, characters, staff, relations, recs, reviews, topics, indexes } = data
  const title = titleOf(subject)
  const isEpisodic = subject.type === 2 || subject.type === 6 || subject.type === 3

  const blocks: Record<SubjectBlock, () => VNode | false | null | undefined> = {
    tags: () =>
      subject.tags.length > 0 && (
        <Section title='标签'>
          <Collapsible height={92}>
            <div class='tags'>
              {subject.tags.map(tag => (
                <button
                  key={tag.name}
                  class='tag'
                  data-active={interest?.tags.includes(tag.name)}
                  onClick={() => push('Browse', { type: subject.type, tag: tag.name })}
                >
                  {decode(tag.name)} <small>{tag.count}</small>
                </button>
              ))}
            </div>
          </Collapsible>
        </Section>
      ),
    links: () => (
      <Section title='播放与跳转'>
        <div class='hscroll'>
          <LinkPills target={subject} />
        </div>
      </Section>
    ),
    episodes: () =>
      isEpisodic ? (
        <EpisodeSection id={id} data={data} interest={interest} />
      ) : (
        subject.type === 1 &&
        !!interest && <BookSection id={id} subject={subject} interest={interest} />
      ),
    summary: () =>
      !!subject.summary && (
        <Section
          title='简介'
          extra={
            isForeign(subject.summary) && (
              <button class='pill' onClick={() => showTranslation(subject.summary)}>
                <Icon name='translate' size={16} /> 翻译
              </button>
            )
          }
        >
          <div class='text'>
            <Collapsible>
              <BBCode>{subject.summary}</BBCode>
            </Collapsible>
          </div>
        </Section>
      ),
    previews: () => <PreviewSection subject={subject} />,
    infobox: () => (
      <Section title='详情'>
        <div class='text'>
          <Collapsible height={150}>
            <Infobox items={subject.infobox} />
          </Collapsible>
        </div>
      </Section>
    ),
    rating: () =>
      subject.rating.total > 0 &&
      !settings.value.isScoreHidden && <RatingSection subject={subject} />,
    characters: () =>
      characters.length > 0 && (
        <Section title='角色' onMore={() => push('Characters', { id, title })}>
          <div class='hscroll'>
            {characters.slice(0, 14).map(({ character, casts }) => (
              <MonoCard
                key={character.id}
                kind='character'
                mono={character}
                note={casts.length ? titleOf(casts[0].person) : undefined}
              />
            ))}
          </div>
        </Section>
      ),
    staff: () =>
      staff.length > 0 && (
        <Section title='制作人员' onMore={() => push('Staff', { id, title })}>
          <div class='hscroll'>
            {staff.slice(0, 14).map(({ staff: person, positions }) => (
              <MonoCard
                key={person.id}
                kind='person'
                mono={person}
                note={positions.map(({ type }) => type.cn || type.jp).join('、')}
              />
            ))}
          </div>
        </Section>
      ),
    pilgrimage: () => subject.type === 2 && <PilgrimageSection id={id} title={title} />,
    relations: () =>
      relations.length > 0 && (
        <Section title='关联'>
          <div class='hscroll'>
            {relations.map(({ subject: item, relation }) => (
              <SubjectCard key={item.id} subject={item} note={relation.cn} />
            ))}
          </div>
        </Section>
      ),
    recs: () =>
      recs.length > 0 && (
        <Section title='猜你喜欢'>
          <div class='hscroll'>
            {recs.map(({ subject: item }) => (
              <SubjectCard key={item.id} subject={item} />
            ))}
          </div>
        </Section>
      ),
    indexes: () =>
      indexes.length > 0 && (
        <Section title='收录目录'>
          {indexes.map(index => (
            <IndexItem key={index.id} index={index} />
          ))}
        </Section>
      ),
    friends: () => !!me.value && <FriendSection id={id} title={title} type={subject.type} />,
    reviews: () =>
      reviews.length > 0 && (
        <Section title='评论' onMore={() => push('Reviews', { id, title })}>
          {reviews.map(({ user, entry }) => (
            <BlogItem key={entry.id} blog={entry} user={user} />
          ))}
        </Section>
      ),
    topics: () =>
      topics.length > 0 && (
        <Section title='讨论版' onMore={() => push('Topics', { id, title })}>
          {topics.map(topic => (
            <TopicItem key={topic.id} topic={topic} />
          ))}
        </Section>
      ),
    comments: () => <CommentSection id={id} data={data} />
  }
  const shown = subjectBlocks.value.filter(key => !settings.value.subjectHidden.includes(key))

  return (
    <Progressive>
      {[
        interest?.comment ? (
          <div key='mine' class='my-comment'>
            <BBCode>{interest.comment}</BBCode>
          </div>
        ) : null,
        ...shown.map(key => <Fragment key={key}>{blocks[key]()}</Fragment>)
      ]}
    </Progressive>
  )
}

const isAlias = ({ key }: SubjectData['infobox'][number]) => key === '中文名' || key === '别名'

const orderInfo = (items: SubjectData['infobox']) =>
  settings.value.isAliasFirst
    ? [...items.filter(isAlias), ...items.filter(item => !isAlias(item))]
    : items

export const Infobox = ({ items }: { items: SubjectData['infobox'] }) => (
  <dl class='infobox'>
    {orderInfo(items).map(({ key, values }) => {
      const text = values.filter(({ v }) => v).map(({ k, v }) => (k ? `${k} ${v}` : v))
      return (
        text.length > 0 && (
          <div key={key}>
            <dt>{key}</dt>
            <dd>
              {text.map((value, index) =>
                /^https?:\/\//.test(value) ? (
                  <a key={index} onClick={() => openUrl(value)}>
                    {value}
                  </a>
                ) : (
                  <span key={index}>
                    {index > 0 && '、'}
                    {decode(value)}
                  </span>
                )
              )}
            </dd>
          </div>
        )
      )
    })}
  </dl>
)

function EpisodeSection({
  id,
  data,
  interest
}: {
  id: number
  data: SubjectHome
  interest?: Interest | null
}) {
  const { subject } = data
  const isCollected = !!interest
  const marked = useQuery(marksKey(id), () => fetchMarkedEpisodes(id), {
    ttl: 10 * 60 * 1000,
    enabled: isCollected
  })
  // 首屏接口只含部分章节
  const isPartial = subject.eps > data.episodes.length || data.episodes.length >= 100
  const all = useQuery(`episodes|${id}`, () => fetchEpisodes(id), {
    ttl: 60 * 60 * 1000,
    enabled: isPartial && !isCollected
  })
  const plain = useMemo<MarkedEpisode[]>(
    () => (all.data || data.episodes).map(episode => ({ episode, status: 0 })),
    [all.data, data.episodes]
  )
  const marks = (isCollected && marked.data) || plain
  if (!marks.length) return null
  const watched = marks.filter(({ status }) => status === 2).length

  return (
    <Section
      title='章节'
      extra={
        <span class='sub small'>
          {watched ? `${watched} / ` : ''}
          {marks.length}
        </span>
      }
      onMore={() => push('Episodes', { id, title: titleOf(subject) })}
    >
      <EpisodeGrid key={String(!!marked.data)} subjectId={id} marks={marks} canMark={isCollected} />
    </Section>
  )
}

function BookSection({
  id,
  subject,
  interest
}: {
  id: number
  subject: SubjectData
  interest: Interest
}) {
  const items = [
    { label: '话', key: 'epStatus' as const, total: subject.eps },
    { label: '卷', key: 'volStatus' as const, total: subject.volumes }
  ]
  const save = (key: 'epStatus' | 'volStatus', value: number) => {
    if (value >= 0) setBookProgress(id, { [key]: value }).catch(toastError)
  }
  return (
    <Section title='进度'>
      <div class='book-progress'>
        {items.map(({ label, key, total }) => (
          <div key={key} class='row'>
            <button
              class='icon-button'
              aria-label={`减少一${label}`}
              onClick={() => save(key, interest[key] - 1)}
            >
              <Icon name='minus' size={20} />
            </button>
            <input
              key={interest[key]}
              type='text'
              inputmode='numeric'
              aria-label={label}
              defaultValue={String(interest[key])}
              onBlur={event => {
                const value = parseInt(event.currentTarget.value)
                if (value >= 0 && value !== interest[key]) save(key, value)
                else event.currentTarget.value = String(interest[key])
              }}
            />
            <span class='sub'>
              / {total || '?'} {label}
            </span>
            <button
              class='icon-button'
              aria-label={`增加一${label}`}
              onClick={() => save(key, interest[key] + 1)}
            >
              <Icon name='plus' size={20} />
            </button>
          </div>
        ))}
      </div>
    </Section>
  )
}

function RatingSection({ subject: { rating } }: { subject: SubjectData }) {
  const max = Math.max(...rating.count)
  return (
    <Section title='评分' extra={<span class='sub small'>{rating.total} 人评分</span>}>
      <div class='chart'>
        {[...rating.count].reverse().map((count, index) => (
          <div key={index} class='chart-item'>
            <span class='sub'>{count ? compact(count) : ''}</span>
            <i
              style={{ height: `${(count / max) * 80}px` }}
              data-active={Math.round(rating.score) === 10 - index}
            />
            <span>{10 - index}</span>
          </div>
        ))}
      </div>
    </Section>
  )
}

/** 首屏接口带有前几条吐槽, 滚动到底部时再加载其余 */
function CommentSection({ id, data }: { id: number; data: SubjectHome }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const { type } = data.subject
  const more = useInfinite<SubjectComment>(
    commentsKey(id),
    offset => fetchSubjectComments(id, offset),
    {
      enabled: isExpanded
    }
  )
  const items = more.items || data.comments

  const handleLike = useCallback(
    (item: SubjectComment, value?: number) =>
      react(
        {
          kind: 'comment',
          mainId: id,
          id: item.id,
          reactions: item.reactions,
          update: reactions => updateCommentReactions(id, item.id, reactions)
        },
        value
      ),
    [id]
  )
  if (!items.length)
    return (
      <Section title='吐槽'>
        <Empty>还没有吐槽</Empty>
      </Section>
    )

  return (
    <Section title='吐槽' onMore={() => push('Comments', { id, title: titleOf(data.subject) })}>
      <List
        items={items}
        hasMore={more.items ? !more.isEnd : data.comments.length >= 10}
        onEnd={() => (isExpanded ? more.loadMore() : setIsExpanded(true))}
      >
        {item => <CommentItem key={item.id} item={item} subjectType={type} onLike={handleLike} />}
      </List>
    </Section>
  )
}

export function updateCommentReactions(
  id: number,
  commentId: number,
  reactions: SubjectComment['reactions']
) {
  const patch = (list: SubjectComment[]) =>
    list.map(item => (item.id === commentId ? { ...item, reactions } : item))
  mutate<SubjectHome>(homeKey(id), home => ({ ...home, comments: patch(home.comments) }))
  ;[0, 1, 2, 3, 4, 5].forEach(type =>
    mutate<{ items: SubjectComment[] }>(`comments|${id}|${type}`, page => ({
      ...page,
      items: patch(page.items)
    }))
  )
}
