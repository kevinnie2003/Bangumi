/** 页面栈 */
import { signal } from '@preact/signals'
import { settings } from './settings'
import { readLocal, writeLocal } from './store'
import type { UserListKind } from './community'
import type { TopicKind } from './types'

/** 各页面的参数 */
export interface Routes {
  Login: undefined
  Subject: { id: number; title?: string; cover?: string }
  SubjectInfo: { id: number; title: string }
  Episodes: { id: number; title: string }
  Comments: { id: number; title: string }
  Characters: { id: number; title: string }
  Staff: { id: number; title: string }
  Topics: { id: number; title: string }
  Reviews: { id: number; title: string }
  Topic: { kind: TopicKind; id: number; title?: string; postId?: number }
  Group: { name: string; title?: string }
  Mono: { kind: 'character' | 'person'; id: number; title?: string; cover?: string }
  User: { username: string; nickname?: string; avatar?: string }
  Friends: { username: string }
  Say: { id: number; username: string }
  UserTimeline: { username: string; nickname?: string }
  Search: { keyword?: string }
  Rank: {
    type?: number
    year?: number
    month?: number
    sort?: string
    tag?: string
    title?: string
  }
  Calendar: undefined
  Indexes: undefined
  Index: { id: number; title?: string }
  Notices: undefined
  Settings: undefined
  Browse: { type?: number; tag?: string }
  Tags: undefined
  Blogs: undefined
  Recommend: undefined
  Series: undefined
  News: undefined
  Yearbook: undefined
  Wiki: undefined
  Revisions: { id: number; title: string }
  Wall: undefined
  Words: { source: 'mine' } | { source: 'subject'; id: number; title: string }
  Backup: undefined
  More: undefined
  Pilgrimage: { id: number; title: string }
  Collects: { id: number; title: string }
  Messages: undefined
  Chat: { id: string; name: string }
  Dollars: undefined
  Bookmarks: undefined
  Groups: undefined
  Members: { name: string; title: string }
  UserList: { kind: UserListKind; username: string }
  Blocks: undefined
  Jumps: undefined
  SubjectLayout: undefined
  MenuLayout: undefined
}

export type RouteName = keyof Routes

export interface Route {
  key: number
  name: RouteName
  params: any
}

let nextKey = 1

/** 离开超过这段时间后从首页开始 */
const RESTORE_WITHIN = 15 * 60 * 1000

export const TAB_KEYS = ['discovery', 'timeline', 'home', 'rakuen', 'user'] as const

export type TabKey = (typeof TAB_KEYS)[number]

export const stack = signal<Route[]>([])

export const tab = signal<TabKey>(initialTab())

function initialTab(): TabKey {
  const { initialTab: key } = settings.value
  return (TAB_KEYS as readonly string[]).includes(key) ? (key as TabKey) : 'home'
}

interface Snapshot {
  tab: TabKey
  stack: Pick<Route, 'name' | 'params'>[]
  time: number
}

/** 系统回收页面后回到之前的位置, 遇到更新后已去掉的页面时停在它的上一页 */
export function restoreNavigation(screens: object) {
  const snapshot = readLocal<Snapshot>('navigation')
  // 先清除, 恢复出错时下次从首页开始
  writeLocal('navigation', null)
  if (!snapshot || Date.now() - snapshot.time > RESTORE_WITHIN) return
  tab.value = snapshot.tab
  const removed = snapshot.stack.findIndex(({ name }) => !(name in screens))
  const kept = removed < 0 ? snapshot.stack : snapshot.stack.slice(0, removed)
  stack.value = kept.map(route => ({ ...route, key: nextKey++ }))
}

export function saveNavigation() {
  const snapshot: Snapshot = {
    tab: tab.value,
    stack: stack.value.map(({ name, params }) => ({ name, params })),
    time: Date.now()
  }
  writeLocal('navigation', snapshot)
}

type Args<K extends RouteName> = undefined extends Routes[K]
  ? [params?: Routes[K]]
  : [params: Routes[K]]

let lastPush = { id: '', time: 0 }

export function push<K extends RouteName>(name: K, ...[params]: Args<K>) {
  // 连续点按只打开一次
  const id = name + JSON.stringify(params)
  const time = Date.now()
  if (id === lastPush.id && time - lastPush.time < 600) return
  lastPush = { id, time }
  navigator.flush()
  stack.value = [...stack.value, { key: nextKey++, name, params: params || {} }]
}

/** 由页面栈组件注册: pop 播放返回动画后移除页面, flush 立即完成未结束的返回 */
export const navigator = { pop: () => {}, flush: () => {} }

export const pop = () => navigator.pop()

export function popToRoot() {
  navigator.flush()
  stack.value = []
}

/** 再次点按当前标签 */
const reselectListeners = new Set<(key: TabKey) => void>()

export function onReselect(listener: (key: TabKey) => void) {
  reselectListeners.add(listener)
  return () => {
    reselectListeners.delete(listener)
  }
}

export function selectTab(key: TabKey) {
  if (tab.value === key) reselectListeners.forEach(listener => listener(key))
  else tab.value = key
}

const TOPIC_PATHS: [RegExp, TopicKind][] = [
  [/^\/(?:group\/topic|rakuen\/topic\/group)\/(\d+)/, 'group'],
  [/^\/(?:subject\/topic|rakuen\/topic\/subject)\/(\d+)/, 'subject'],
  [/^\/(?:ep|subject\/ep|rakuen\/topic\/ep)\/(\d+)/, 'ep'],
  [/^\/blog\/(\d+)/, 'blog'],
  [/^\/rakuen\/topic\/crt\/(\d+)/, 'character'],
  [/^\/rakuen\/topic\/prsn\/(\d+)/, 'person']
]

const SITE = /^(?:https?:)?\/\/(?:www\.)?(?:bgm\.tv|bangumi\.tv|chii\.in)(?=\/|$)/

/** 打开链接: 站内地址在应用内打开, 其余交给浏览器 */
export function openUrl(url: string, title?: string) {
  const isSite = SITE.test(url) || (url.startsWith('/') && !url.startsWith('//'))
  if (isSite) {
    const path = url.replace(SITE, '')
    const postId = Number(path.match(/#post_(\d+)/)?.[1]) || undefined
    for (const [pattern, kind] of TOPIC_PATHS) {
      const id = Number(path.match(pattern)?.[1])
      if (id) return push('Topic', { kind, id, title, postId })
    }
    const say = path.match(/^\/user\/([^/?#]+)\/timeline\/status\/(\d+)/)
    if (say) return push('Say', { username: say[1], id: Number(say[2]) })
    const [, kind, id] = path.match(/^\/(subject|character|person|index)\/(\d+)(?:[/?#]|$)/) || []
    if (kind === 'subject') return push('Subject', { id: Number(id), title })
    if (kind === 'character' || kind === 'person')
      return push('Mono', { kind, id: Number(id), title })
    if (kind === 'index') return push('Index', { id: Number(id), title })
    const user = path.match(/^\/user\/([^/?#]+)\/?(?:[?#]|$)/)
    if (user) return push('User', { username: user[1] })
    const group = path.match(/^\/group\/([^/?#]+)\/?(?:[?#]|$)/)
    if (group) return push('Group', { name: group[1] })
    url = `https://bgm.tv${path}`
  }
  if (/^https?:/.test(url)) window.open(url, '_blank', 'noopener')
}
