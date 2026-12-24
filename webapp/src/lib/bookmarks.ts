/** 收藏的帖子, 只保存在本机 */
import { persisted } from './store'
import type { TopicKind } from './types'

export interface Bookmark {
  kind: TopicKind
  id: number
  title: string
  note: string
  /** 秒 */
  time: number
}

export const bookmarks = persisted<Bookmark[]>('bookmarks', [])

export const isBookmarked = (kind: TopicKind, id: number) =>
  bookmarks.value.some(item => item.kind === kind && item.id === id)

export function toggleBookmark(item: Omit<Bookmark, 'time'>) {
  const has = isBookmarked(item.kind, item.id)
  bookmarks.value = has
    ? bookmarks.value.filter(({ kind, id }) => kind !== item.kind || id !== item.id)
    : [{ ...item, time: Math.floor(Date.now() / 1000) }, ...bookmarks.value]
  return !has
}
