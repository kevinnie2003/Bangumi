/** 吐槽与回复 */
import { fetchSay, fetchSayReplies, submitSayReply } from '../lib/api'
import { decode, timeAgo } from '../lib/format'
import { mutate, useQuery } from '../lib/query'
import { me } from '../lib/session'
import type { TimelineItem } from '../lib/types'
import { BBCode } from '../ui/bbcode'
import { Empty, Header, Status } from '../ui/common'
import { compose } from '../ui/composer'
import { Icon } from '../ui/icon'
import { Avatar } from '../ui/image'
import { openUser } from '../ui/items'
import { react } from '../ui/likes'
import { toast } from '../ui/overlay'
import { Scroll } from '../ui/scroll'
import { fetchUser } from '../lib/api'
import { TimelineRow } from './timeline'

export function Say({ id, username }: { id: number; username: string }) {
  const key = `say|${id}`
  const say = useQuery(key, async () => {
    const [item, user] = await Promise.all([fetchSay(username, id), fetchUser(username)])
    return item && { ...item, user }
  })
  const replies = useQuery(`say-replies|${id}`, () => fetchSayReplies(id), { ttl: 30 * 1000 })
  const refresh = () => Promise.all([say.refresh(), replies.refresh()])

  const reply = (nickname?: string) =>
    compose({
      title: nickname ? `回复 ${nickname}` : '回复',
      draftKey: `say|${id}`,
      initial: nickname ? `@${nickname} ` : '',
      maxLength: 380,
      onSubmit: async content => {
        await submitSayReply(id, content)
        toast('回复成功')
        await replies.refresh()
      }
    })

  const handleLike = (item: TimelineItem, value?: number) =>
    react(
      {
        kind: 'say',
        mainId: item.uid,
        id: item.id,
        reactions: item.reactions,
        update: reactions => mutate<TimelineItem>(key, data => ({ ...data, reactions }))
      },
      value
    )

  return (
    <div class='screen'>
      <Header title='吐槽' />
      <Scroll onRefresh={refresh} class='topic'>
        {say.data && <TimelineRow item={say.data as TimelineItem} onLike={handleLike} />}
        {say.data === null && <Empty>这条吐槽不存在或已被删除</Empty>}
        <div class='topic-divider'>回复</div>
        {replies.data?.map(item => (
          <div
            key={item.id}
            class='item'
            onClick={() =>
              item.creatorID !== me.value?.id &&
              reply(item.creator && decode(item.creator.username))
            }
          >
            <span
              onClick={event => {
                event.stopPropagation()
                openUser(item.creator)
              }}
            >
              <Avatar src={item.creator?.avatar.medium} size={36} />
            </span>
            <div class='item-body'>
              <span class='bold small'>{item.creator && decode(item.creator.nickname)}</span>
              <BBCode>{item.content}</BBCode>
              <span class='sub small'>{timeAgo(item.createdAt)}</span>
            </div>
          </div>
        ))}
        {replies.data?.length === 0 && <div class='state'>还没有回复</div>}
        <Status {...replies} />
      </Scroll>
      <div class='topic-bar'>
        <button class='topic-input' onClick={() => reply()}>
          <Icon name='pencil' size={16} /> 回复吐槽
        </button>
      </div>
    </div>
  )
}
