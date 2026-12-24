/** 帖子收藏与浏览历史 */
import { bookmarks } from '../lib/bookmarks'
import { timeAgo } from '../lib/format'
import { push } from '../lib/router'
import type { TopicKind } from '../lib/types'
import { clearHistory, history } from '../lib/visits'
import { Empty, Header, IconButton, List } from '../ui/common'
import { confirm } from '../ui/overlay'
import { Pager } from '../ui/pager'
import { Scroll } from '../ui/scroll'

const KIND_LABELS: Record<TopicKind, string> = {
  group: '小组',
  subject: '条目',
  ep: '章节',
  character: '角色',
  person: '人物',
  blog: '日志'
}

interface Entry {
  kind: TopicKind
  id: number
  title: string
  note?: string
  time: number
}

export function Bookmarks() {
  const clear = async () => {
    if (await confirm('清除浏览历史? 新回复的标记也会一并清除', '清除')) clearHistory()
  }
  return (
    <div class='screen'>
      <Header
        title='帖子'
        right={<IconButton name='trash' label='清除浏览历史' onClick={clear} />}
      />
      <Pager tabs={['收藏', '浏览历史']}>
        {index => <Entries items={index ? history() : bookmarks.value} />}
      </Pager>
    </div>
  )
}

const Entries = ({ items }: { items: Entry[] }) => (
  <Scroll>
    {items.length ? (
      <List items={items}>
        {({ kind, id, title, note, time }) => (
          <div key={`${kind}${id}`} class='item' onClick={() => push('Topic', { kind, id, title })}>
            <div class='item-body'>
              <span class='title'>{title}</span>
              <p class='sub small'>
                {[KIND_LABELS[kind], note, timeAgo(time)].filter(Boolean).join(' / ')}
              </p>
            </div>
          </div>
        )}
      </List>
    ) : (
      <Empty />
    )}
  </Scroll>
)
