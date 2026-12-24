/** 文字与时间 */
import { settings } from './settings'
import type { CollectionType, SubjectType } from './types'

export const SUBJECT_TYPES: { type: SubjectType; label: string }[] = [
  { type: 2, label: '动画' },
  { type: 1, label: '书籍' },
  { type: 4, label: '游戏' },
  { type: 3, label: '音乐' },
  { type: 6, label: '三次元' }
]

export const typeLabel = (type: SubjectType) =>
  SUBJECT_TYPES.find(item => item.type === type)?.label || ''

const VERBS: Record<SubjectType, string> = { 1: '读', 2: '看', 3: '听', 4: '玩', 6: '看' }

/** 收藏状态的名称, 随条目类型变化 */
export function statusLabel(status: CollectionType, type: SubjectType = 2) {
  const verb = VERBS[type]
  return { 1: `想${verb}`, 2: `${verb}过`, 3: `在${verb}`, 4: '搁置', 5: '抛弃' }[status]
}

export const COLLECTION_TYPES: CollectionType[] = [1, 2, 3, 4, 5]

export const SCORE_LABELS = [
  '',
  '不忍直视',
  '很差',
  '差',
  '较差',
  '不过不失',
  '还行',
  '推荐',
  '力荐',
  '神作',
  '超神作'
]

const pad = (value: number) => String(value).padStart(2, '0')

export function formatDate(seconds: number, hasTime = false) {
  const date = new Date(seconds * 1000)
  const day = `${date.getFullYear() % 100}-${date.getMonth() + 1}-${date.getDate()}`
  return hasTime ? `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}` : day
}

export function timeAgo(seconds: number) {
  const past = Math.max(0, Date.now() / 1000 - seconds)
  if (past < 60) return '刚刚'
  if (past < 3600) return `${Math.floor(past / 60)}分钟前`
  if (past < 86400) return `${Math.floor(past / 3600)}小时前`
  if (past < 86400 * 7) return `${Math.floor(past / 86400)}天前`
  return formatDate(seconds, past < 86400 * 300)
}

export function dayLabel(seconds: number) {
  const date = new Date(seconds * 1000)
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - date.setHours(0, 0, 0, 0)) / 86400000)
  if (days <= 0) return '今天'
  if (days === 1) return '昨天'
  if (days === 2) return '前天'
  return formatDate(seconds)
}

/** 本地日期, 如 2026-01-31 */
export const today = () => {
  const date = new Date()
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
}

export const decode = (text: string) =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (raw, decimal, hex, name) => {
    if (decimal) return String.fromCodePoint(Number(decimal))
    if (hex) return String.fromCodePoint(parseInt(hex, 16))
    return ENTITIES[name] ?? raw
  })

export const titleOf = ({ nameCN, name }: { nameCN?: string; name?: string }) =>
  decode((settings.value.isOriginalFirst ? name || nameCN : nameCN || name) || '')

export const compact = (value: number) =>
  value >= 10000 ? `${(value / 10000).toFixed(1)}万` : String(value)
