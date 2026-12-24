/** 好友 */
import { fetchFriends } from '../lib/api'
import { useInfinite } from '../lib/query'
import type { User } from '../lib/types'
import { Header } from '../ui/common'
import { UserItem } from '../ui/items'
import { InfiniteList } from './subject-lists'

export function Friends({ username }: { username: string }) {
  const query = useInfinite<User>(`friends|${username}`, offset => fetchFriends(username, offset), {
    ttl: 10 * 60 * 1000
  })
  return (
    <div class='screen'>
      <Header title={<span>好友{query.total ? ` (${query.total})` : ''}</span>} />
      <InfiniteList query={query}>
        {(user: User) => <UserItem key={user.id} user={user} />}
      </InfiniteList>
    </div>
  )
}
