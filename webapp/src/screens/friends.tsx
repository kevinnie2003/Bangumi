/** 好友 */
import { fetchFriends } from '../lib/api'
import { decode } from '../lib/format'
import { useInfinite } from '../lib/query'
import type { User } from '../lib/types'
import { Header } from '../ui/common'
import { Avatar } from '../ui/image'
import { openUser } from '../ui/items'
import { InfiniteList } from './subject-lists'

export function Friends({ username }: { username: string }) {
  const query = useInfinite<User>(`friends|${username}`, offset => fetchFriends(username, offset), {
    ttl: 10 * 60 * 1000
  })
  return (
    <div class='screen'>
      <Header title={<span>好友{query.total ? ` (${query.total})` : ''}</span>} />
      <InfiniteList query={query}>
        {(user: User) => (
          <div key={user.id} class='item' onClick={() => openUser(user)}>
            <Avatar src={user.avatar.medium} />
            <div class='item-body'>
              <span class='title'>
                {decode(user.nickname)} <small>@{user.username}</small>
              </span>
              <p class='sub small clamp-1'>{decode(user.sign)}</p>
            </div>
          </div>
        )}
      </InfiniteList>
    </div>
  )
}
