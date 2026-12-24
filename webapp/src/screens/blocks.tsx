/** 屏蔽管理 */
import { useState } from 'preact/hooks'
import { blocks, toggleGroupBlock, toggleUserBlock } from '../lib/blocks'
import { push } from '../lib/router'
import { Header, IconButton } from '../ui/common'
import { Scroll } from '../ui/scroll'
import { Group, Toggle } from './setting-items'

export function Blocks() {
  const { users, groups, words } = blocks.value
  const [word, setWord] = useState('')

  const add = () => {
    const next = word.trim()
    if (next && !words.includes(next)) blocks.value = { ...blocks.value, words: [...words, next] }
    setWord('')
  }

  return (
    <div class='screen'>
      <Header title='屏蔽' />
      <Scroll>
        <Group title='内容' note='只在这个 App 内隐藏, 不影响网页上的绝交'>
          <Toggle name='isDefaultAvatarHidden' label='隐藏默认头像用户的内容' />
          <Toggle name='isNsfwHidden' label='隐藏敏感条目' note='站点标记为敏感内容的条目' />
        </Group>
        <Group title='关键字' note='标题或内容包含关键字的帖子、回复与吐槽不再显示'>
          <form
            class='row gap setting'
            onSubmit={event => {
              event.preventDefault()
              add()
            }}
          >
            <input
              class='grow'
              placeholder='添加关键字'
              value={word}
              onInput={event => setWord(event.currentTarget.value)}
            />
            <button class='button' type='submit' disabled={!word.trim()}>
              添加
            </button>
          </form>
          {words.map(item => (
            <Removable
              key={item}
              label={item}
              onRemove={() =>
                (blocks.value = { ...blocks.value, words: words.filter(value => value !== item) })
              }
            />
          ))}
        </Group>
        <Group title='用户' note='在用户主页或回复的菜单中添加'>
          {users.map(user => (
            <Removable
              key={user.username}
              label={user.nickname}
              note={`@${user.username}`}
              onOpen={() => push('User', { username: user.username })}
              onRemove={() => toggleUserBlock(user)}
            />
          ))}
          {!users.length && <p class='setting sub'>没有屏蔽的用户</p>}
        </Group>
        <Group title='小组' note='在小组页面的菜单中添加'>
          {groups.map(({ name, title }) => (
            <Removable
              key={name}
              label={title}
              onOpen={() => push('Group', { name, title })}
              onRemove={() => toggleGroupBlock(name, title)}
            />
          ))}
          {!groups.length && <p class='setting sub'>没有屏蔽的小组</p>}
        </Group>
      </Scroll>
    </div>
  )
}

const Removable = ({
  label,
  note,
  onOpen,
  onRemove
}: {
  label: string
  note?: string
  onOpen?: () => void
  onRemove: () => void
}) => (
  <div class='row gap setting'>
    <div class='grow' onClick={onOpen}>
      {label}
      {note && <p class='sub small'>{note}</p>}
    </div>
    <IconButton name='close' label={`移除 ${label}`} size={20} onClick={onRemove} />
  </div>
)
