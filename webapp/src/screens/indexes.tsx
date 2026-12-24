/** 目录 */
import { episodeLabel, fetchIndex, fetchIndexes, fetchIndexRelated } from '../lib/api'
import { decode, formatDate, titleOf } from '../lib/format'
import { nameOf } from '../lib/blocks'
import { setCollected } from '../lib/community'
import { mutate, useInfinite, useQuery } from '../lib/query'
import { push } from '../lib/router'
import type { Index as IndexData, IndexRelated, SlimIndex } from '../lib/types'
import { BBCode } from '../ui/bbcode'
import { Collapsible, Header, IconButton } from '../ui/common'
import { requireLogin } from '../ui/composer'
import { Avatar } from '../ui/image'
import { IndexItem, MonoItem, openUser, SubjectItem } from '../ui/items'
import { toast, toastError } from '../ui/overlay'
import { Pager } from '../ui/pager'
import { share } from '../ui/share'
import { InfiniteList } from './subject-lists'

export const Indexes = () => (
  <div class='screen'>
    <Header title='目录' />
    <Pager tabs={['最新', '热门']}>{index => <IndexList order={index ? 'hot' : 'latest'} />}</Pager>
  </div>
)

function IndexList({ order }: { order: 'latest' | 'hot' }) {
  const query = useInfinite<SlimIndex>(`indexes|${order}`, offset => fetchIndexes(order, offset))
  return (
    <InfiniteList query={query}>
      {(index: SlimIndex) => <IndexItem key={index.id} index={index} />}
    </InfiniteList>
  )
}

export function Index({ id, title }: { id: number; title?: string }) {
  const index = useQuery(`index|${id}`, () => fetchIndex(id))
  const related = useInfinite<IndexRelated>(`index-related|${id}`, offset =>
    fetchIndexRelated(id, offset)
  )
  const { data } = index
  const heading = data ? decode(data.title) : title || ''
  const isCollected = !!data?.collectedAt

  const toggleCollected = async () => {
    if (!requireLogin()) return
    const apply = (isOn: boolean) =>
      mutate<IndexData>(`index|${id}`, value => ({
        ...value,
        collectedAt: isOn ? Math.floor(Date.now() / 1000) : undefined
      }))
    apply(!isCollected)
    try {
      await setCollected(`indices/${id}`, !isCollected)
      toast(isCollected ? '已取消收藏' : '已收藏')
    } catch (error) {
      apply(isCollected)
      toastError(error)
    }
  }

  return (
    <div class='screen'>
      <Header
        title={<span>{heading}</span>}
        right={
          <>
            <IconButton
              name={isCollected ? 'heart' : 'heart-outline'}
              label={isCollected ? '取消收藏' : '收藏'}
              onClick={toggleCollected}
            />
            <IconButton
              name='share'
              label='分享'
              size={22}
              onClick={() => share(heading, `https://bgm.tv/index/${id}`)}
            />
          </>
        }
      />
      <InfiniteList
        query={related}
        header={
          data && (
            <div class='text group-head'>
              <h2 class='title'>{decode(data.title)}</h2>
              <div class='row gap' onClick={() => openUser(data.user)}>
                <Avatar src={data.user?.avatar.medium} size={30} />
                <span class='sub small'>
                  {data.user && nameOf(data.user)} · {data.total} 项 · {data.collects} 人收藏 ·{' '}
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

function Related({
  item: { subject, character, person, episode, comment }
}: {
  item: IndexRelated
}) {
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
