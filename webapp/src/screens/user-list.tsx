/** 用户的日志、目录、小组、收藏的角色与人物 */
import { createBlog, fetchUserList, type UserListKind } from '../lib/community'
import { invalidate, useInfinite } from '../lib/query'
import { push } from '../lib/router'
import { me } from '../lib/session'
import type { SlimBlog, SlimGroup, SlimIndex, SlimMono } from '../lib/types'
import { Header, IconButton } from '../ui/common'
import { compose } from '../ui/composer'
import { BlogItem, GroupItem, IndexItem, MonoItem } from '../ui/items'
import { InfiniteList } from './subject-lists'

const TITLES: Record<UserListKind, string> = {
  blogs: '日志',
  indexes: '目录',
  groups: '小组',
  characters: '收藏的角色',
  persons: '收藏的人物'
}

type Item = SlimBlog | SlimGroup | SlimIndex | SlimMono

export function UserList({ kind, username }: { kind: UserListKind; username: string }) {
  const query = useInfinite<Item>(`user-${kind}|${username}`, offset =>
    fetchUserList(kind, username, offset)
  )
  const isOwn = username === me.value?.username

  const post = () =>
    compose({
      title: '写日志',
      heading: '标题',
      placeholder: '内容',
      draftKey: 'blog',
      onSubmit: async (content, title) => {
        const id = await createBlog(title, content)
        invalidate(`user-blogs|${username}`)
        push('Topic', { kind: 'blog', id, title })
      }
    })

  return (
    <div class='screen'>
      <Header
        title={TITLES[kind]}
        right={
          kind === 'blogs' &&
          isOwn && <IconButton name='pencil' label='写日志' size={22} onClick={post} />
        }
      />
      <InfiniteList query={query}>
        {(item: Item) => {
          switch (kind) {
            case 'blogs':
              return <BlogItem key={item.id} blog={item as SlimBlog} />
            case 'indexes':
              return <IndexItem key={item.id} index={item as SlimIndex} />
            case 'groups':
              return <GroupItem key={item.id} group={item as SlimGroup} />
            default:
              return (
                <MonoItem
                  key={item.id}
                  kind={kind === 'characters' ? 'character' : 'person'}
                  mono={item as SlimMono}
                />
              )
          }
        }}
      </InfiniteList>
    </div>
  )
}
