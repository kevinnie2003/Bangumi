/** 条目页的预览图、圣地巡礼、好友收藏与加入目录 */
import { nameOf } from '../lib/blocks'
import {
  addToIndex,
  createIndex,
  fetchCollects,
  fetchUserList,
  type SubjectCollect
} from '../lib/community'
import { decode, statusLabel, timeAgo } from '../lib/format'
import { useSites } from '../lib/onair'
import { invalidate, useInfinite, useQuery } from '../lib/query'
import { push } from '../lib/router'
import { me } from '../lib/session'
import { fetchPilgrimage, fetchPreviews, pilgrimageUrl } from '../lib/sources'
import type { SlimIndex, Subject, SubjectType } from '../lib/types'
import { toPlain } from '../ui/bbcode'
import { Header, Section, Stars, Status, useNear } from '../ui/common'
import { compose, requireLogin } from '../ui/composer'
import { Icon } from '../ui/icon'
import { Avatar, RemoteImage, viewImage } from '../ui/image'
import { openUser } from '../ui/items'
import { showMenu, toast, toastError } from '../ui/overlay'
import { Pager } from '../ui/pager'
import { Scroll } from '../ui/scroll'
import { InfiniteList } from './subject-lists'

const DAY = 24 * 60 * 60 * 1000

export function PreviewSection({ subject }: { subject: Subject }) {
  const { ref, isNear } = useNear()
  const sites = useSites(subject.id)
  const isAvailable = subject.type === 4 || sites.some(({ site }) => site.startsWith('bilibili'))
  const { data } = useQuery(`previews|${subject.id}`, () => fetchPreviews(subject, sites), {
    ttl: 7 * DAY,
    enabled: isNear && isAvailable
  })
  return (
    <div ref={ref}>
      {!!data?.length && (
        <Section title='预览图'>
          <div class='hscroll'>
            {data.slice(0, 30).map(({ image, thumb, label }) => (
              <button key={image} class='preview' onClick={() => viewImage(image, true)}>
                <span class='cover'>
                  <img src={thumb} loading='lazy' decoding='async' alt='' />
                </span>
                {label && <span class='clamp-1 sub'>{label}</span>}
              </button>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

const usePilgrimage = (id: number, enabled = true) =>
  useQuery(`pilgrimage|${id}`, () => fetchPilgrimage(id), { ttl: 7 * DAY, enabled })

const POINT_THUMB = '?plan=h160'

export function PilgrimageSection({ id, title }: { id: number; title: string }) {
  const { ref, isNear } = useNear()
  const { data } = usePilgrimage(id, isNear)
  const points = data?.points.filter(({ image }) => image) || []
  return (
    <div ref={ref}>
      {!!data && (
        <Section
          title='圣地巡礼'
          extra={
            <span class='sub small'>
              {data.city} {data.total} 处
            </span>
          }
          onMore={() => push('Pilgrimage', { id, title })}
        >
          {points.length > 0 && (
            <div class='hscroll'>
              {points.slice(0, 12).map(point => (
                <button
                  key={point.id}
                  class='preview'
                  onClick={() => viewImage(point.image.replace(/\?.*$/, ''), true)}
                >
                  <span class='cover'>
                    <img
                      src={point.image.replace(/\?.*$/, POINT_THUMB)}
                      loading='lazy'
                      decoding='async'
                      alt=''
                    />
                  </span>
                  <span class='clamp-1 sub'>{point.name}</span>
                </button>
              ))}
            </div>
          )}
        </Section>
      )}
    </div>
  )
}

export function Pilgrimage({ id, title }: { id: number; title: string }) {
  const query = usePilgrimage(id)
  return (
    <div class='screen'>
      <Header
        title={<span>圣地巡礼 · {title}</span>}
        right={
          <button
            class='icon-button'
            aria-label='打开地图'
            onClick={() => window.open(pilgrimageUrl(id), '_blank', 'noopener')}
          >
            <Icon name='map' />
          </button>
        }
      />
      <Scroll onRefresh={query.refresh}>
        {query.data?.points.map(({ id: key, name, image, episode, geo }) => (
          <div
            key={key}
            class='item'
            onClick={() =>
              window.open(`https://maps.apple.com/?ll=${geo.join()}&q=${geo.join()}`, '_blank')
            }
          >
            {image && (
              <span class='pilgrimage-image' onClick={event => event.stopPropagation()}>
                <RemoteImage src={image} isShown />
              </span>
            )}
            <div class='item-body'>
              <span class='title'>{name}</span>
              <p class='sub small'>
                {[episode ? `第 ${episode} 话` : '', geo.map(value => value.toFixed(5)).join(', ')]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>
        ))}
        <Status {...query} />
        {query.data && (
          <p class='sub small state-note'>
            数据来自 Anitabi, 点按地点在地图中打开
            {query.data.total > query.data.points.length &&
              `, 这里显示其中 ${query.data.points.length} 处`}
          </p>
        )}
      </Scroll>
    </div>
  )
}

const collectIdOf = ({ user }: SubjectCollect) => user.id

export function FriendSection({
  id,
  title,
  type
}: {
  id: number
  title: string
  type: SubjectType
}) {
  const { ref, isNear } = useNear()
  const { data } = useQuery(`friend-collects|${id}`, () => fetchCollects(id, 'friends', 0, 12), {
    ttl: 30 * 60 * 1000,
    enabled: isNear
  })
  return (
    <div ref={ref}>
      {!!data?.data.length && (
        <Section
          title='好友的收藏'
          extra={<span class='sub small'>{data.total} 人</span>}
          onMore={() => push('Collects', { id, title })}
        >
          <div class='hscroll'>
            {data.data.map(({ user, interest }) => (
              <button key={user.id} class='card-item friend' onClick={() => openUser(user)}>
                <Avatar src={user.avatar.medium} size={48} />
                <span class='title clamp-1'>{nameOf(user)}</span>
                <span class='sub'>
                  {statusLabel(interest.type, type)}
                  {interest.rate > 0 && ` ★${interest.rate}`}
                </span>
              </button>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

/** 收藏了条目的用户 */
export function Collects({ id, title }: { id: number; title: string }) {
  const tabs = me.value ? ['全站', '好友'] : ['全站']
  return (
    <div class='screen'>
      <Header title={<span>{title}</span>} />
      <Pager tabs={tabs}>{index => <CollectList id={id} mode={index ? 'friends' : 'all'} />}</Pager>
    </div>
  )
}

function CollectList({ id, mode }: { id: number; mode: 'all' | 'friends' }) {
  const query = useInfinite<SubjectCollect & { id?: number }>(
    `collects|${id}|${mode}`,
    offset => fetchCollects(id, mode, offset),
    { idOf: collectIdOf }
  )
  return (
    <InfiniteList query={query} empty='还没有人收藏'>
      {({ user, interest }) => (
        <div key={user.id} class='item' onClick={() => openUser(user)}>
          <Avatar src={user.avatar.medium} />
          <div class='item-body'>
            <div class='row gap'>
              <span class='bold small clamp-1'>{nameOf(user)}</span>
              {interest.rate > 0 && <Stars score={interest.rate} />}
            </div>
            <span class='sub small'>
              {statusLabel(interest.type, 2)} · {timeAgo(interest.updatedAt)}
            </span>
            {interest.comment && <p class='small clamp-3'>{toPlain(interest.comment)}</p>}
          </div>
        </div>
      )}
    </InfiniteList>
  )
}

/** 选择自己的目录, 或新建后加入 */
export async function showIndexMenu(subjectId: number) {
  if (!requireLogin()) return
  const { username } = me.value!
  const add = (indexId: number) =>
    addToIndex(indexId, subjectId).then(() => {
      invalidate(`user-indexes|${username}`)
      toast('已加入目录')
    })
  try {
    const { data } = await fetchUserList('indexes', username, 0)
    showMenu(
      [
        ...(data as SlimIndex[]).map(index => ({
          label: (
            <>
              {decode(index.title)} <span class='sub small'>{index.total}</span>
            </>
          ),
          icon: 'folder' as const,
          onSelect: () => add(index.id).catch(toastError)
        })),
        {
          label: '新建目录',
          icon: 'plus',
          onSelect: () =>
            compose({
              title: '新建目录',
              placeholder: '目录名称',
              draftKey: 'index',
              maxLength: 80,
              onSubmit: async title => add((await createIndex(title)).id)
            })
        }
      ],
      '加入目录'
    )
  } catch (error) {
    toastError(error)
  }
}
