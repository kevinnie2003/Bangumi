/** 小组 */
import { fetchGroup, fetchTopicsOfGroup } from '../lib/api'
import { decode, formatDate } from '../lib/format'
import { useInfinite, useQuery } from '../lib/query'
import type { Topic } from '../lib/types'
import { BBCode } from '../ui/bbcode'
import { Collapsible, Header } from '../ui/common'
import { Avatar } from '../ui/image'
import { TopicItem } from '../ui/items'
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
  return (
    <div class='screen'>
      <Header title={<span>{data ? decode(data.title) : title}</span>} />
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
