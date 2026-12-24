/** 短信 */
import { useEffect, useRef } from 'preact/hooks'
import {
  fetchChat,
  fetchConversations,
  replyChat,
  sendMessage,
  type Conversation,
  type Message
} from '../lib/community'
import { invalidate, useInfinite, useQuery } from '../lib/query'
import { openUrl, push } from '../lib/router'
import { Header, IconButton, Status } from '../ui/common'
import { compose } from '../ui/composer'
import { Icon } from '../ui/icon'
import { Avatar, viewImage } from '../ui/image'
import { toast } from '../ui/overlay'
import { Pager } from '../ui/pager'
import { Scroll } from '../ui/scroll'
import { useReady } from '../ui/stack'
import { InfiniteList } from './subject-lists'

export const Messages = () => (
  <div class='screen'>
    <Header title='短信' />
    <Pager tabs={['收件箱', '发件箱']}>
      {index => <ConversationList box={index ? 'outbox' : 'inbox'} />}
    </Pager>
  </div>
)

function ConversationList({ box }: { box: 'inbox' | 'outbox' }) {
  const query = useInfinite<Conversation>(
    `messages|${box}`,
    offset => fetchConversations(box, offset),
    { ttl: 60 * 1000 }
  )
  return (
    <InfiniteList query={query} empty='没有短信'>
      {({ id, name, avatar, title, time, isUnread }: Conversation) => (
        <div key={id} class='item' onClick={() => push('Chat', { id, name })}>
          <Avatar src={avatar} />
          <div class='item-body'>
            <div class='row gap'>
              <span class='title clamp-1 grow'>{name}</span>
              {isUnread && <span class='dot' />}
              <span class='sub small nowrap'>{time}</span>
            </div>
            <p class='sub small clamp-2'>{title}</p>
          </div>
        </div>
      )}
    </InfiniteList>
  )
}

export function Chat({ id, name }: { id: string; name: string }) {
  const query = useQuery(`chat|${id}`, () => fetchChat(id), { ttl: 0 })
  const scroller = useRef<HTMLDivElement>(null)
  const isReady = useReady()
  const { data } = query
  const count = data?.messages.length

  // 最新的短信在最后
  useEffect(() => {
    if (isReady && count) scroller.current!.scrollTop = scroller.current!.scrollHeight
  }, [isReady, count])

  const reply = () =>
    compose({
      title: `回复 ${data?.name || name}`,
      placeholder: '说点什么',
      draftKey: `chat|${id}`,
      onSubmit: async content => {
        await replyChat(id, content)
        toast('已发送')
        await query.refresh()
        invalidate('messages|')
      }
    })

  return (
    <div class='screen'>
      <Header
        title={<span>{data?.name || name}</span>}
        right={
          data?.username && (
            <IconButton
              name='account'
              label='查看用户'
              onClick={() => push('User', { username: data.username })}
            />
          )
        }
      />
      <Scroll scrollRef={scroller} onRefresh={query.refresh}>
        {data && isReady ? (
          data.messages.map(item => <Bubble key={item.key} item={item} />)
        ) : (
          <Status {...query} data={undefined} />
        )}
      </Scroll>
      <div class='topic-bar'>
        <button class='topic-input' disabled={!data} onClick={reply}>
          <Icon name='pencil' size={16} /> 回复
        </button>
      </div>
    </div>
  )
}

function handleContentClick(event: MouseEvent) {
  const target = event.target as HTMLElement
  const link = target.closest('a')?.dataset.href
  if (link) openUrl(link)
  else if (target instanceof HTMLImageElement) viewImage(target.src, true)
}

function Bubble({ item }: { item: Message }) {
  const { type, isSelf, avatar, content, time } = item
  if (type === 'label') return <p class='chat-label sub small'>{content}</p>
  return (
    <div class='chat-row' data-self={isSelf}>
      <Avatar src={avatar} size={34} />
      <div>
        <div
          class='chat-bubble bbcode'
          onClick={handleContentClick}
          // 内容已在 fetchChat 中只保留文字、链接与图片
          dangerouslySetInnerHTML={{ __html: content }}
        />
        <span class='sub small'>{time}</span>
      </div>
    </div>
  )
}

export const writeMessage = (user: { id: number; username: string; nickname: string }) =>
  compose({
    title: `给 ${user.nickname} 发短信`,
    heading: '标题',
    placeholder: '内容',
    draftKey: `message|${user.username}`,
    onSubmit: async (content, title) => {
      await sendMessage(user.id, title, content)
      invalidate('messages|')
      toast('已发送')
    }
  })
