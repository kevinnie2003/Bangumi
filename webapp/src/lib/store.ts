/** 本地存储: 小数据放 localStorage 以便同步读取, 接口缓存放 IndexedDB */
import { effect, signal, type Signal } from '@preact/signals'

const PREFIX = 'bgm:'

export function readLocal<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key) || 'null')
  } catch {
    return null
  }
}

export function writeLocal(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(PREFIX + key)
    else localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {}
}

/** 自动保存到本地的 signal */
export function persisted<T>(key: string, initial: T): Signal<T> {
  const saved = readLocal<T>(key)
  const isRecord = initial && typeof initial === 'object' && !Array.isArray(initial)
  const state = signal<T>(
    saved === null ? initial : isRecord ? { ...initial, ...(saved as object) } : saved
  )
  let isFirst = true
  effect(() => {
    const { value } = state
    if (!isFirst) writeLocal(key, value)
    isFirst = false
  })
  return state
}

const DB_NAME = 'bangumi-web'
const STORE_NAME = 'cache'
const MAX_ENTRIES = 600

export interface CacheEntry {
  data: unknown
  time: number
}

let database: Promise<IDBDatabase> | null = null

function open() {
  database ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME).createIndex('time', 'time')
    }
    request.onsuccess = () => {
      // iOS 长时间处于后台时会回收连接, 下次重新打开
      request.result.onclose = () => (database = null)
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
  })
  return database
}

async function run<T>(mode: IDBTransactionMode, operate: (store: IDBObjectStore) => IDBRequest<T>) {
  try {
    const db = await open()
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode)
      const request = operate(transaction.objectStore(STORE_NAME))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = transaction.onabort = () => reject(transaction.error)
    })
  } catch {
    database = null
    return undefined
  }
}

/** 数据库多久没有响应时视为没有缓存 */
const READ_TIMEOUT = 1500

export const readCache = (key: string) =>
  Promise.race([
    run<CacheEntry>('readonly', store => store.get(key) as IDBRequest<CacheEntry>),
    new Promise<undefined>(resolve => setTimeout(resolve, READ_TIMEOUT))
  ])

export const writeCache = (key: string, entry: CacheEntry) =>
  run('readwrite', store => store.put(entry, key))

export const clearCache = () => run('readwrite', store => store.clear() as IDBRequest<undefined>)

/** 删除最久未更新的缓存 */
export async function trimCache() {
  const count = (await run('readonly', store => store.count())) || 0
  let excess = count - MAX_ENTRIES
  if (excess <= 0) return
  const db = await open()
  const cursor = db
    .transaction(STORE_NAME, 'readwrite')
    .objectStore(STORE_NAME)
    .index('time')
    .openCursor()
  cursor.onsuccess = () => {
    if (!cursor.result || excess-- <= 0) return
    cursor.result.delete()
    cursor.result.continue()
  }
}
