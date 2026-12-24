/** 目录 */
import { episodeLabel, fetchIndex, fetchIndexes, fetchIndexRelated } from '../lib/api'
import { decode, formatDate, titleOf } from '../lib/format'
import { useInfinite, useQuery } from '../lib/query'
import { push } from '../lib/router'
import type { IndexRelated, SlimIndex } from '../lib/types'
import { BBCode } from '../ui/bbcode'
import { Collapsible, Header } from '../ui/common'
import { Avatar } from '../ui/image'
import { IndexItem, MonoItem, openUser, SubjectItem } from '../ui/items'
import { Pager } from '../ui/pager'
import { InfiniteList } from './subject-lists'

export const Indexes = () => (
  <div class='screen'>
    <Header title='目录' />
    <Pager tabs={['最近更新', '热门']}>{index => <IndexList order={index ? 'collects' : 'updated'} />}</Pager>
  </div>
)

function IndexList({ order }: { order: 'updated' | 'collects' }) {
  const query = useInfinite<SlimIndex>(`indexes|${order}`, offset => fetchIndexes(order, offset))
  return (
    <InfiniteList query={query}>
      {(index: SlimIndex) => <IndexItem key={index.id} index={index} />}
    </InfiniteList>
  )
}

export function Index({ id, title }: { id: number; title?: string }) {
  const index = useQuery(`index|${id}`, () => fetchIndex(id))
  const related = useInfinite<IndexRelated>(`index-related|${id}`, offset => fetchIndexRelated(id, offset))
  const { data } = index
  return (
    <div class='screen'>
      <Header title={<span>{data ? decode(data.title) : title}</span>} />
      <InfiniteList
        query={related}
        header={
          data && (
            <div class='text group-head'>
              <h2 class='title'>{decode(data.title)}</h2>
              <div class='row gap' onClick={() => openUser(data.user)}>
                <Avatar src={data.user?.avatar.medium} size={30} />
                <span class='sub small'>
                  {data.user && decode(data.user.nickname)} · {data.total} 项 · {data.collects} 人收藏 ·{' '}
                  {formatDate(data.updatedAt)} 更新
                </span>
              </div>
              {data.desc && (
                <Collapsible height={90}>
                  <BBCode>{data.desc}</BBCode>
                </Collapsible>
              )}
            </div>
          )
        }
      >
        {(item: IndexRelated) => <Related key={item.id} item={item} />}
      </InfiniteList>
    </div>
  )
}

function Related({ item: { subject, character, person, episode, comment } }: { item: IndexRelated }) {
  const content = subject ? (
    <SubjectItem subject={subject} />
  ) : character ? (
    <MonoItem kind='character' mono={character} />
  ) : person ? (
    <MonoItem kind='person' mono={person} />
  ) : episode ? (
    <div class='item' onClick={() => push('Topic', { kind: 'ep', id: episode.id })}>
      <span class='title'>
        {episodeLabel(episode)} {titleOf(episode)}
      </span>
    </div>
  ) : null
  return (
    <>
      {content}
      {content && comment && (
        <div class='my-comment'>
          <BBCode>{comment}</BBCode>
        </div>
      )}
    </>
  )
}
