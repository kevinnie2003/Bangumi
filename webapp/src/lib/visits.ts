/** 看过的帖子与当时的回复数, 用于显示新回复与浏览历史 */
import { persisted } from './store'
import type { TopicKind } from './types'

export interface Visit {
  replies: number
  /** 秒 */
  time: number
  title?: string
}

const LIMIT = 500

const visits = persisted<Record<string, Visit>>('visits', {})

export const visitOf = (kind: string, id: number): Visit | undefined =>
  visits.value[`${kind}/${id}`]

export function recordVisit(kind: string, id: number, replies: number, title: string) {
  const next = { ...visits.value }
  // 重新插入以保持按访问先后排列
  delete next[`${kind}/${id}`]
  next[`${kind}/${id}`] = { replies, title, time: Math.floor(Date.now() / 1000) }
  const keys = Object.keys(next)
  keys.slice(0, Math.max(0, keys.length - LIMIT)).forEach(key => delete next[key])
  visits.value = next
}

/** 最近看过的在前 */
export const history = () =>
  Object.entries(visits.value)
    .filter(([, { title }]) => title)
    .map(([key, visit]) => {
      const [kind, id] = key.split('/')
      return { ...visit, kind: kind as TopicKind, id: Number(id), title: visit.title! }
    })
    .reverse()

export const clearHistory = () => (visits.value = {})
