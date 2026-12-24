/** 屏蔽与用户备注, 只保存在本机 */
import { decode } from './format'
import { settings } from './settings'
import { persisted } from './store'
import type { SimpleUser, SlimSubject } from './types'

export interface BlockedUser {
  username: string
  nickname: string
}

interface Blocks {
  users: BlockedUser[]
  groups: { name: string; title: string }[]
  words: string[]
}

export const blocks = persisted<Blocks>('blocks', { users: [], groups: [], words: [] })

type Person = Partial<SimpleUser> & { avatar?: { large: string } }

export const isUserBlocked = (user?: Person) =>
  !!user &&
  (blocks.value.users.some(item => item.username === user.username) ||
    (settings.value.isDefaultAvatarHidden && /\/icon\.jpg/.test(user.avatar?.large || '')))

export const isGroupBlocked = (name?: string) =>
  !!name && blocks.value.groups.some(item => item.name === name)

export const isTextBlocked = (text?: string) =>
  !!text && blocks.value.words.some(word => text.toLowerCase().includes(word.toLowerCase()))

export const isSubjectHidden = (subject?: Pick<SlimSubject, 'nsfw'>) =>
  !!subject?.nsfw && settings.value.isNsfwHidden

export function toggleUserBlock({ username, nickname }: BlockedUser) {
  const { users } = blocks.value
  const isBlocked = users.some(item => item.username === username)
  blocks.value = {
    ...blocks.value,
    users: isBlocked
      ? users.filter(item => item.username !== username)
      : [...users, { username, nickname }]
  }
  return !isBlocked
}

export function toggleGroupBlock(name: string, title: string) {
  const { groups } = blocks.value
  const isBlocked = groups.some(item => item.name === name)
  blocks.value = {
    ...blocks.value,
    groups: isBlocked ? groups.filter(item => item.name !== name) : [...groups, { name, title }]
  }
  return !isBlocked
}

/** 用户名对应的备注 */
export const remarks = persisted<Record<string, string>>('remarks', {})

export function setRemark(username: string, remark: string) {
  const { [username]: _, ...rest } = remarks.value
  remarks.value = remark ? { ...rest, [username]: remark } : rest
}

/** 昵称, 有备注时附在后面 */
export function nameOf(user: { username?: string; nickname: string }) {
  const remark = user.username && remarks.value[user.username]
  return remark ? `${decode(user.nickname)} (${remark})` : decode(user.nickname)
}
