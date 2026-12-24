/** 小组列表与成员 */
import { nameOf } from '../lib/blocks'
import { fetchGroupMembers, fetchGroups, fetchUserList } from '../lib/community'
import { formatDate } from '../lib/format'
import { useInfinite } from '../lib/query'
import { me } from '../lib/session'
import type { Page, SlimGroup, User } from '../lib/types'
import { Header } from '../ui/common'
import { GroupItem, UserItem } from '../ui/items'
import { Pager } from '../ui/pager'
import { InfiniteList } from './subject-lists'

const SORTS = [
  { label: '人数', sort: 'members' },
  { label: '最新讨论', sort: 'updated' },
  { label: '新建', sort: 'created' }
] as const

export function Groups() {
  const tabs = SORTS.map(({ label }) => label as string)
  return (
    <div class='screen'>
      <Header title='小组' />
      <Pager tabs={me.value ? ['我的', ...tabs] : tabs}>
        {index => {
          const order = SORTS[me.value ? index - 1 : index]
          return order ? (
            <GroupList sort={order.sort} />
          ) : (
            <GroupList username={me.value!.username} />
          )
        }}
      </Pager>
    </div>
  )
}

function GroupList({
  sort,
  username
}: {
  sort?: (typeof SORTS)[number]['sort']
  username?: string
}) {
  const query = useInfinite<SlimGroup>(`groups|${sort || username}`, offset =>
    sort
      ? fetchGroups(sort, offset)
      : (fetchUserList('groups', username!, offset) as Promise<Page<SlimGroup>>)
  )
  return (
    <InfiniteList query={query}>
      {(group: SlimGroup) => <GroupItem key={group.id} group={group} />}
    </InfiniteList>
  )
}

type Member = { uid: number; user?: User; joinedAt?: number; id?: number }

export function Members({ name, title }: { name: string; title: string }) {
  const query = useInfinite<Member>(`members|${name}`, offset => fetchGroupMembers(name, offset), {
    idOf: item => item.uid
  })
  return (
    <div class='screen'>
      <Header title={<span>{title} 的成员</span>} />
      <InfiniteList query={query}>
        {({ uid, user, joinedAt }: Member) =>
          user && (
            <UserItem
              key={uid}
              user={user}
              note={joinedAt ? `${formatDate(joinedAt)} 加入` : nameOf(user)}
            />
          )
        }
      </InfiniteList>
    </div>
  )
}
