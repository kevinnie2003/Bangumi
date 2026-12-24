/** 小组 */
import { fetchGroup, fetchTopicsOfGroup } from '../lib/api'
import { decode, formatDate } from '../lib/format'
import { isGroupBlocked, toggleGroupBlock } from '../lib/blocks'
import { createTopic, setGroupJoined } from '../lib/community'
import { invalidate, mutate, useInfinite, useQuery } from '../lib/query'
import { push } from '../lib/router'
import type { Group as GroupData, Topic } from '../lib/types'
import { BBCode } from '../ui/bbcode'
import { Collapsible, Header, IconButton } from '../ui/common'
import { compose, requireLogin } from '../ui/composer'
import { Avatar } from '../ui/image'
import { TopicItem } from '../ui/items'
import { confirm, showMenu, toast, toastError } from '../ui/overlay'
import { share } from '../ui/share'
import { InfiniteList } from './subject-lists'

export function Group({ name, title }: { name: string; title?: string }) {
  const group = useQuery(`group|${name}`, () => fetchGroup(name), { ttl: 60 * 60 * 1000 })
  const topics = useInfinite<Topic>(
    `group-topics|${name}`,
    offset => fetchTopicsOfGroup(name, offset),
    {
      ttl: 60 * 1000
    }
  )
  const { data } = group
  const heading = data ? decode(data.title) : title || name
  const url = `https://bgm.tv/group/${name}`
  const isJoined = !!data?.membership

  const post = () =>
    compose({
      title: `在 ${heading} 发帖`,
      heading: '标题',
      placeholder: '内容',
      draftKey: `group|${name}`,
      onSubmit: async (content, topicTitle) => {
        const id = await createTopic({ kind: 'group', name }, topicTitle, content)
        invalidate(`group-topics|${name}`)
        push('Topic', { kind: 'group', id, title: topicTitle })
      }
    })

  const toggleJoined = async () => {
    if (!requireLogin()) return
    if (isJoined && !(await confirm(`退出 ${heading}?`, '退出小组'))) return
    try {
      await setGroupJoined(name, !isJoined)
      mutate<GroupData>(`group|${name}`, value => ({
        ...value,
        membership: isJoined ? undefined : { joinedAt: Math.floor(Date.now() / 1000) }
      }))
      toast(isJoined ? '已退出小组' : '已加入小组')
    } catch (error) {
      toastError(error)
    }
  }

  const openMenu = () =>
    showMenu([
      { label: '发新帖', icon: 'pencil', onSelect: post },
      {
        label: '小组成员',
        icon: 'group',
        onSelect: () => push('Members', { name, title: heading })
      },
      {
        label: isJoined ? '退出小组' : '加入小组',
        icon: isJoined ? 'logout' : 'plus',
        onSelect: toggleJoined
      },
      {
        label: isGroupBlocked(name) ? '取消屏蔽小组' : '屏蔽小组',
        icon: 'mask',
        onSelect: () => toast(toggleGroupBlock(name, heading) ? '已屏蔽' : '已取消屏蔽')
      },
      { label: '分享', icon: 'share', onSelect: () => share(heading, url) },
      {
        label: '在浏览器中打开',
        icon: 'external',
        onSelect: () => window.open(url, '_blank', 'noopener')
      }
    ])

  return (
    <div class='screen'>
      <Header
        title={<span>{heading}</span>}
        right={
          <>
            <IconButton name='pencil' label='发新帖' size={22} onClick={post} />
            <IconButton name='more' label='更多' onClick={openMenu} />
          </>
        }
      />
      <InfiniteList
        query={topics}
        header={
          data && (
            <div class='text group-head'>
              <div class='row gap'>
                <Avatar src={data.icon.large} size={64} />
                <div class='grow'>
                  <strong class='title'>{decode(data.title)}</strong>
                  <p class='sub small'>
                    {data.members} 位成员 · {formatDate(data.createdAt)} 创建
                    {isJoined && ' · 已加入'}
                  </p>
                </div>
              </div>
              {data.description && (
                <Collapsible height={90}>
                  <BBCode>{data.description}</BBCode>
                </Collapsible>
              )}
            </div>
          )
        }
      >
        {(topic: Topic) => <TopicItem key={topic.id} topic={topic} hasAvatar />}
      </InfiniteList>
    </div>
  )
}
