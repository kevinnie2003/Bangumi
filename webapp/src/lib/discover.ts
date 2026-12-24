/** 发现页的各种数据: 标签、日志、维基、猜你喜欢、关联系列 */
import { fetchAllCollections, p1, v0 } from './api'
import { me } from './session'
import type {
  Collected,
  CollectionType,
  Images,
  Page,
  SlimBlog,
  SlimSubject,
  SubjectType
} from './types'

export const fetchTags = (type: SubjectType, offset: number) =>
  p1<Page<{ name: string; count: number }>>(`/channels/${type}/tags`, { limit: 100, offset })

export const fetchChannelBlogs = (type: SubjectType, offset: number) =>
  p1<Page<SlimBlog>>(`/channels/${type}/blogs`, { limit: 20, offset })

// ---------------------------------------------------------------- 维基

export interface Contribution {
  id: number
  subjectID: number
  name: string
  commitMessage: string
  createdAt: number
}

export const fetchContributions = (username: string, offset: number) =>
  p1<Page<Contribution>>(`/wiki/users/${username}/contributions/subjects`, { limit: 30, offset })

export interface Revision {
  id: number
  creator: { username: string; nickname: string }
  commitMessage: string
  createdAt: number
}

export const fetchRevisions = (id: number, offset: number) =>
  p1<Page<Revision>>(`/wiki/subjects/${id}/history-summary`, { limit: 30, offset })

export const fetchRecentWiki = () =>
  p1<{ id: number; createdAt: number }[]>('/wiki/recent/subjects')

export const fetchSlimSubject = (id: number) => p1<SlimSubject>(`/subjects/${id}`)

// ---------------------------------------------------------------- 收藏的统计

const RECOMMEND_SEEDS = 24
const POOL_SIZE = 6

/** 限制同时进行的请求数 */
export async function mapPool<T, R>(items: T[], run: (item: T) => Promise<R>) {
  const results: (R | undefined)[] = []
  const queue = items.map((item, index) => ({ item, index }))
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      results[next.index] = await run(next.item).catch(() => undefined)
    }
  }
  await Promise.all(Array.from({ length: POOL_SIZE }, work))
  return results
}

const collectionsOf = async (type: SubjectType, statuses: CollectionType[]) =>
  (
    await Promise.all(statuses.map(status => fetchAllCollections(me.value!.username, type, status)))
  ).flat()

export interface Recommended {
  subject: SlimSubject
  /** 因为收藏了哪些条目而推荐 */
  reasons: string[]
  score: number
}

/** 以评分高和最近看过的收藏为依据, 汇总站内的相似条目 */
export async function fetchRecommended(type: SubjectType): Promise<Recommended[]> {
  const all = await collectionsOf(type, [1, 2, 3, 4, 5])
  const collected = new Set(all.map(({ subject }) => subject.id))
  const newest = Math.max(...all.map(item => item.updatedAt), 0)
  const weightOf = ({ rate, updatedAt }: Collected) =>
    (rate || 6) + 2 * Math.max(0, 1 - (newest - updatedAt) / (365 * 24 * 3600))
  const seeds = all
    .filter(item => (item.type === 2 || item.type === 3) && (!item.rate || item.rate >= 7))
    .sort((a, b) => weightOf(b) - weightOf(a))
    .slice(0, RECOMMEND_SEEDS)

  const pages = await mapPool(seeds, ({ subject }) =>
    p1<Page<{ subject: SlimSubject; sim?: number }>>(`/subjects/${subject.id}/recs`, { limit: 10 })
  )
  const found = new Map<number, Recommended>()
  pages.forEach((page, index) => {
    const seed = seeds[index]
    page?.data.forEach(({ subject }, order) => {
      if (collected.has(subject.id)) return
      const item = found.get(subject.id) || { subject, reasons: [], score: 0 }
      item.reasons.push(seed.subject.nameCN || seed.subject.name)
      item.score += weightOf(seed) * (1 - order / 20) + subject.rating.score / 4
      found.set(subject.id, item)
    })
  })
  return [...found.values()].sort((a, b) => b.score - a.score).slice(0, 80)
}

interface Related {
  id: number
  type: SubjectType
  name: string
  name_cn: string
  relation: string
  images?: Images
}

export interface SeriesItem {
  id: number
  name: string
  nameCN: string
  cover: string
  relation: string
  status?: CollectionType
}

export interface Series {
  id: number
  items: SeriesItem[]
}

const SERIES_RELATIONS = /前传|续集|总集篇|番外篇|主线故事|剧场版|不同演绎|衍生/
const SERIES_LIMIT = 120

/** 把收藏的动画按前传、续集等关系归为系列 */
export async function fetchSeries(): Promise<Series[]> {
  const all = await collectionsOf(2, [1, 2, 3, 4, 5])
  const known = new Map(all.map(item => [item.subject.id, item]))
  const seeds = all
    .filter(item => item.type === 2 || item.type === 3)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, SERIES_LIMIT)
  const relations = await mapPool(seeds, ({ subject }) =>
    v0<Related[]>(`/subjects/${subject.id}/subjects`)
  )

  const parents = new Map<number, number>()
  const rootOf = (id: number): number => {
    const parent = parents.get(id) ?? id
    return parent === id ? id : rootOf(parent)
  }
  const nodes = new Map<number, SeriesItem>()
  seeds.forEach(({ subject, type }, index) => {
    nodes.set(subject.id, {
      ...subject,
      relation: nodes.get(subject.id)?.relation || '',
      status: type
    })
    relations[index]
      ?.filter(item => item.type === 2 && SERIES_RELATIONS.test(item.relation))
      .forEach(item => {
        if (!nodes.has(item.id)) {
          nodes.set(item.id, {
            id: item.id,
            name: item.name,
            nameCN: item.name_cn,
            cover: item.images?.common || '',
            relation: item.relation,
            status: known.get(item.id)?.type
          })
        }
        parents.set(rootOf(item.id), rootOf(subject.id))
      })
  })
  const groups = new Map<number, SeriesItem[]>()
  nodes.forEach(item => {
    const root = rootOf(item.id)
    groups.set(root, [...(groups.get(root) || []), item])
  })
  return [...groups.entries()]
    .filter(([, items]) => items.length > 1)
    .map(([id, items]) => ({ id, items: items.sort((a, b) => a.id - b.id) }))
}

/** 全部收藏, 用于导出 */
export const fetchEverything = async (onProgress: (message: string) => void) => {
  const types: [SubjectType, string][] = [
    [2, '动画'],
    [1, '书籍'],
    [3, '音乐'],
    [4, '游戏'],
    [6, '三次元']
  ]
  const result: Collected[] = []
  for (const [type, label] of types) {
    onProgress(`正在读取${label}`)
    result.push(...(await collectionsOf(type, [1, 2, 3, 4, 5])))
  }
  return result
}
