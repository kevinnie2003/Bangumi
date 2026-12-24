/** 电波提醒 */
import { useEffect } from 'preact/hooks'
import { clearNotices, fetchNotices, fetchUnreadCount } from '../lib/api'
import { mutate, useQuery } from '../lib/query'
import { openUrl, push } from '../lib/router'
import { me } from '../lib/session'
import type { Notice } from '../lib/types'
import { Empty, Header, List, Status } from '../ui/common'
import { Avatar } from '../ui/image'
import { Scroll } from '../ui/scroll'
import { unreadKey } from './home'

export function Notices() {
  return (
    <div class='screen'>
      <Header title='电波提醒' />
      {me.value ? (
        <NoticeList />
      ) : (
        <div class='state state-page'>
          <p>登录后查看提醒</p>
          <button class='button button-main' onClick={() => push('Login')}>
            登录
          </button>
        </div>
      )}
    </div>
  )
}

function NoticeList() {
  const query = useQuery('notices', fetchNotices, { ttl: 0 })

  // 看到列表后标为已读
  useEffect(() => {
    if (!query.data || query.isLoading) return
    fetchUnreadCount()
      .then(async ({ count, clearPath }) => {
        if (count && clearPath) await clearNotices(clearPath)
        mutate<{ count: number }>(unreadKey, data => ({ ...data, count: 0 }))
      })
      .catch(() => {})
  }, [query.data, query.isLoading])

  return (
    <Scroll onRefresh={query.refresh}>
      {query.data?.length === 0 && <Empty />}
      {query.data && (
        <List items={query.data}>
          {(item: Notice) => (
            <div
              key={item.id}
              class='item'
              onClick={() => item.url && openUrl(item.url, item.title)}
            >
              <span
                onClick={event => {
                  event.stopPropagation()
                  if (item.user.username) push('User', { username: item.user.username })
                }}
              >
                <Avatar src={item.user.avatar} />
              </span>
              <div class='item-body'>
                <span class='bold'>{item.user.nickname}</span>
                <p>
                  {item.before} <span class='main'>{item.title}</span> {item.after}
                </p>
              </div>
            </div>
          )}
        </List>
      )}
      <Status {...query} />
    </Scroll>
  )
}
