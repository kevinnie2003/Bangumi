/** Dollars 聊天室 */
import { useEffect } from 'preact/hooks'
import { fetchDollars, submitDollar } from '../lib/community'
import { decode } from '../lib/format'
import { useQuery } from '../lib/query'
import { BBCode } from '../ui/bbcode'
import { Empty, Header, List, Status } from '../ui/common'
import { compose } from '../ui/composer'
import { Icon } from '../ui/icon'
import { Avatar } from '../ui/image'
import { Scroll } from '../ui/scroll'

const REFRESH_INTERVAL = 20 * 1000

export function Dollars() {
  const query = useQuery('dollars', fetchDollars, { ttl: 0 })

  useEffect(() => {
    const check = () => document.visibilityState === 'visible' && query.refresh()
    const timer = setInterval(check, REFRESH_INTERVAL)
    return () => clearInterval(timer)
  }, [])

  const send = () =>
    compose({
      title: 'Dollars',
      placeholder: '说点什么',
      draftKey: 'dollars',
      onSubmit: async content => {
        await submitDollar(content)
        await query.refresh()
      }
    })

  return (
    <div class='screen'>
      <Header title='Dollars' />
      <Scroll onRefresh={query.refresh}>
        {query.data?.length === 0 && <Empty />}
        {query.data && (
          <List items={query.data}>
            {({ id, name, avatar, text, color }) => (
              <div key={id} class='chat-row'>
                <Avatar src={avatar} size={38} />
                <div>
                  <span class='bold small'>{decode(name)}</span>
                  <div
                    class='chat-bubble dollar'
                    style={/^(#|rgb)[\w(), .]+$/.test(color) ? { background: color } : undefined}
                  >
                    <BBCode>{text}</BBCode>
                  </div>
                </div>
              </div>
            )}
          </List>
        )}
        <Status {...query} />
      </Scroll>
      <div class='topic-bar'>
        <button class='topic-input' onClick={send}>
          <Icon name='pencil' size={16} /> 说点什么
        </button>
      </div>
    </div>
  )
}
