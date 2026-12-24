/** 维基: 最近更新、自己的贡献与条目修订记录 */
import {
  fetchContributions,
  fetchRecentWiki,
  fetchRevisions,
  fetchSlimSubject,
  type Contribution,
  type Revision
} from '../lib/discover'
import { decode, formatDate, timeAgo } from '../lib/format'
import { useInfinite, useQuery } from '../lib/query'
import { push } from '../lib/router'
import { me } from '../lib/session'
import { Header, List, Status, useNear } from '../ui/common'
import { SubjectItem } from '../ui/items'
import { Pager } from '../ui/pager'
import { Scroll } from '../ui/scroll'
import { InfiniteList } from './subject-lists'

export const Wiki = () => (
  <div class='screen'>
    <Header title='维基' />
    <Pager tabs={me.value ? ['最近更新', '我的贡献'] : ['最近更新']}>
      {index => (index ? <Contributions username={me.value!.username} /> : <Recent />)}
    </Pager>
  </div>
)

function Recent() {
  const query = useQuery('wiki-recent', fetchRecentWiki, { ttl: 5 * 60 * 1000 })
  return (
    <Scroll onRefresh={query.refresh}>
      {query.data && (
        <List items={query.data} initial={8} step={8}>
          {item => <RecentItem key={item.id} {...item} />}
        </List>
      )}
      <Status {...query} />
    </Scroll>
  )
}

function RecentItem({ id, createdAt }: { id: number; createdAt: number }) {
  const { ref, isNear } = useNear(200)
  const { data, error } = useQuery(`slim|${id}`, () => fetchSlimSubject(id), {
    ttl: 60 * 60 * 1000,
    enabled: isNear
  })
  // 已删除或需要登录才能查看的条目
  if (error) return null
  return (
    <div ref={ref} class='wiki-item'>
      {data && (
        <SubjectItem subject={data} note={<span class='nowrap'>{timeAgo(createdAt)}</span>} />
      )}
    </div>
  )
}

function Contributions({ username }: { username: string }) {
  const query = useInfinite<Contribution>(`contributions|${username}`, offset =>
    fetchContributions(username, offset)
  )
  return (
    <InfiniteList query={query} empty='还没有编辑过条目'>
      {({ id, subjectID, name, commitMessage, createdAt }: Contribution) => (
        <div
          key={id}
          class='item'
          onClick={() => push('Subject', { id: subjectID, title: decode(name) })}
        >
          <div class='item-body'>
            <span class='title'>{decode(name)}</span>
            <p class='sub small'>
              {[formatDate(createdAt, true), decode(commitMessage)].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
      )}
    </InfiniteList>
  )
}

export function Revisions({ id, title }: { id: number; title: string }) {
  const query = useInfinite<Revision>(`revisions|${id}`, offset => fetchRevisions(id, offset))
  return (
    <div class='screen'>
      <Header title={<span>修订记录 · {title}</span>} />
      <InfiniteList query={query} empty='没有修订记录'>
        {({ id: key, creator, commitMessage, createdAt }: Revision) => (
          <div
            key={key}
            class='item'
            onClick={() => push('User', { username: creator.username, nickname: creator.nickname })}
          >
            <div class='item-body'>
              <span class='title'>{decode(commitMessage) || '修改条目'}</span>
              <p class='sub small'>
                {decode(creator.nickname)} · {formatDate(createdAt, true)}
              </p>
            </div>
          </div>
        )}
      </InfiniteList>
    </div>
  )
}
