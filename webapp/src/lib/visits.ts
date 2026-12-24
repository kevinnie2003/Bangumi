/** 看过的帖子与当时的回复数, 用于显示新回复 */
import { persisted } from './store'

interface Visit {
  replies: number
  /** 秒 */
  time: number
}

const LIMIT = 500

const visits = persisted<Record<string, Visit>>('visits', {})

export const visitOf = (kind: string, id: number): Visit | undefined =>
  visits.value[`${kind}/${id}`]

export function recordVisit(kind: string, id: number, replies: number) {
  const next = { ...visits.value }
  // 重新插入以保持按访问先后排列
  delete next[`${kind}/${id}`]
  next[`${kind}/${id}`] = { replies, time: Math.floor(Date.now() / 1000) }
  const keys = Object.keys(next)
  keys.slice(0, Math.max(0, keys.length - LIMIT)).forEach(key => delete next[key])
  visits.value = next
}
