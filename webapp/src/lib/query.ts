/** 接口缓存: 先显示已有数据, 过期时在后台更新 */
import { signal, type Signal } from '@preact/signals'
import { useEffect, useRef } from 'preact/hooks'
import { me } from './session'
import { readCache, writeCache } from './store'
import type { Page } from './types'

export interface QueryState<T> {
  data?: T
  error?: Error
  isLoading: boolean
  /** 数据取得时间, 0 表示需要更新 */
  time: number
}

interface Entry<T> {
  state: Signal<QueryState<T>>
  restored?: Promise<void>
  request?: Promise<void>
}

const MINUTE = 60 * 1000

const entries = new Map<string, Entry<unknown>>()

/** 清空缓存的次数, 变化时已显示的内容重新加载 */
const generation = signal(0)

/** 不同账号的数据互不共用 */
const scoped = (key: string) => `${me.value?.username || ''}|${key}`

function entryOf<T>(key: string): Entry<T> {
  const id = scoped(key)
  let entry = entries.get(id) as Entry<T> | undefined
  if (!entry) {
    entry = { state: signal<QueryState<T>>({ isLoading: false, time: 0 }) }
    entries.set(id, entry as Entry<unknown>)
  }
  return entry
}

function restore<T>(key: string, entry: Entry<T>) {
  entry.restored ||= readCache(scoped(key)).then(cached => {
    if (cached && entry.state.value.data === undefined) {
      entry.state.value = { ...entry.state.value, data: cached.data as T, time: cached.time }
    }
  })
  return entry.restored
}

function save<T>(key: string, entry: Entry<T>, data: T, time = Date.now()) {
  entry.state.value = { data, time, isLoading: false }
  writeCache(scoped(key), { data, time: time || Date.now() })
}

function load<T>(key: string, fetcher: () => Promise<T>) {
  const entry = entryOf<T>(key)
  entry.request ||= (async () => {
    entry.state.value = { ...entry.state.value, isLoading: true }
    try {
      save(key, entry, await fetcher())
    } catch (error) {
      entry.state.value = { ...entry.state.value, isLoading: false, error: error as Error }
    } finally {
      entry.request = undefined
    }
  })()
  return entry.request
}

interface QueryOptions {
  /** 数据保持有效的时长, 毫秒 */
  ttl?: number
  enabled?: boolean
}

export interface QueryResult<T> extends QueryState<T> {
  refresh: () => Promise<void>
}

export function useQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  { ttl = 5 * MINUTE, enabled = true }: QueryOptions = {}
): QueryResult<T> {
  const { value: version } = generation
  const entry = entryOf<T>(key)
  const latest = useRef(fetcher)
  latest.current = fetcher

  const id = scoped(key)
  useEffect(() => {
    if (!enabled) return
    let isActive = true
    restore(key, entry).then(() => {
      if (isActive && Date.now() - entry.state.value.time > ttl) load(key, () => latest.current())
    })
    return () => {
      isActive = false
    }
  }, [id, enabled, version])

  const state = entry.state.value
  return {
    ...state,
    isLoading: state.isLoading || (enabled && state.data === undefined && !state.error),
    refresh: () => load(key, () => latest.current())
  }
}

/** 提前加载一组数据, 全部取得或失败后完成 */
export async function prefetch<T, I>(
  items: I[],
  keyOf: (item: I) => string,
  fetcher: (item: I) => Promise<T>,
  ttl: number
) {
  const queue = [...items]
  const work = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      const key = keyOf(item)
      const entry = entryOf<T>(key)
      const target = item
      await restore(key, entry)
      if (Date.now() - entry.state.value.time > ttl) await load(key, () => fetcher(target))
    }
  }
  await Promise.all(Array.from({ length: 4 }, work))
}

/** 本地修改已缓存的数据 */
export function mutate<T>(key: string, updater: (data: T) => T) {
  const entry = entryOf<T>(key)
  const { data, time } = entry.state.value
  if (data !== undefined) save(key, entry, updater(data), time)
}

export const peek = <T>(key: string) => entryOf<T>(key).state.value.data

/** 使缓存在下次使用时更新 */
export function invalidate(prefix: string) {
  const id = scoped(prefix)
  entries.forEach((entry, key) => {
    if (key.startsWith(id)) entry.state.value = { ...entry.state.value, time: 0 }
  })
}

export function clearQueries() {
  entries.clear()
  generation.value++
}

interface InfiniteData<T> {
  items: T[]
  total?: number
  /** 下一页的位置 */
  offset: number
  isEnd: boolean
}

export interface InfiniteResult<T> {
  items?: T[]
  total?: number
  error?: Error
  isLoading: boolean
  isEnd: boolean
  refresh: () => Promise<void>
  loadMore: () => void
}

/** 分页列表, fetchPage 的参数为已加载的条数与最后一项 */
export function useInfinite<T extends { id?: number | string }>(
  key: string,
  fetchPage: (offset: number, last?: T) => Promise<Page<T>>,
  options: QueryOptions & { idOf?: (item: T) => unknown } = {}
): InfiniteResult<T> {
  const { idOf = (item: T) => item.id } = options
  const isLoadingMore = useRef(false)
  const query = useQuery<InfiniteData<T>>(
    key,
    async () => {
      const { data, total } = await fetchPage(0)
      return { items: data, total, offset: data.length, isEnd: isEnd(data, data.length, total) }
    },
    options
  )

  const loadMore = async () => {
    const { data } = query
    if (!data || data.isEnd || isLoadingMore.current || query.isLoading) return
    isLoadingMore.current = true
    try {
      const page = await fetchPage(data.offset, data.items[data.items.length - 1])
      mutate<InfiniteData<T>>(key, current => {
        // 加载期间列表已刷新
        if (current.offset !== data.offset) return current
        const seen = new Set(current.items.map(idOf))
        const offset = current.offset + page.data.length
        return {
          items: [...current.items, ...page.data.filter(item => !seen.has(idOf(item)))],
          total: page.total ?? current.total,
          offset,
          isEnd: isEnd(page.data, offset, page.total)
        }
      })
    } catch {
      // 再次滚动到底部时重试
    } finally {
      isLoadingMore.current = false
    }
  }

  return {
    items: query.data?.items,
    total: query.data?.total,
    error: query.error,
    isLoading: query.isLoading,
    isEnd: query.data?.isEnd ?? false,
    refresh: query.refresh,
    loadMore
  }
}

const isEnd = (page: unknown[], offset: number, total?: number) =>
  !page.length || (total !== undefined && offset >= total)
