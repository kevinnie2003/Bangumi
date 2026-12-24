/** 首次打开时沿用旧版 (pwa/) 保存在同一网址下的登录与主题 */
import { fetchProfile, parseCookies, session } from './session'
import { setSetting } from './settings'
import { readLocal, writeLocal } from './store'
import type { Profile } from './types'

const DB_NAME = 'bangumi-pwa'
const STORE_NAME = 'async-storage'

const KEYS = {
  token: 'User|accessToken|state',
  cookie: 'User|userCookie|state',
  user: 'User|userInfo|state',
  mode: 'Theme|mode|state',
  system: 'System|setting|state'
}

interface Legacy {
  token?: { access_token?: string; refresh_token?: string }
  cookie?: { cookie?: string; tourist?: number }
  user?: Partial<Profile>
  mode?: string
  system?: { autoColorScheme?: boolean }
}

/** 旧版数据库, 不存在时为 null */
const open = () =>
  new Promise<IDBDatabase | null>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME)
    // 不存在时会触发升级, 中止后不留下空库
    request.onupgradeneeded = () => request.transaction!.abort()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      request.error?.name === 'AbortError' ? resolve(null) : reject(request.error)
  })

function readAll(db: IDBDatabase) {
  return new Promise<Legacy>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly')
    const store = transaction.objectStore(STORE_NAME)
    const requests = Object.entries(KEYS).map(([name, key]) => [name, store.get(key)] as const)
    transaction.oncomplete = () =>
      resolve(
        Object.fromEntries(
          requests.map(([name, { result }]) => [name, JSON.parse(result || 'null') ?? undefined])
        )
      )
    transaction.onerror = transaction.onabort = () => reject(transaction.error)
  })
}

/** 登录信息只保留一份 */
function removeLogin(db: IDBDatabase) {
  return new Promise<void>(resolve => {
    const transaction = db.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    store.delete(KEYS.token)
    store.delete(KEYS.cookie)
    transaction.oncomplete = transaction.onerror = transaction.onabort = () => resolve()
  })
}

async function apply({ token, cookie, user, mode, system }: Legacy) {
  if (system?.autoColorScheme === false && (mode === 'light' || mode === 'dark')) {
    setSetting('theme', mode)
  }
  if (!token?.access_token || !cookie?.cookie || cookie.tourist) return false
  const isComplete = user?.id && user.username && user.nickname && user.avatar?.large
  session.value = {
    current: {
      accessToken: token.access_token,
      refreshToken: token.refresh_token || '',
      // 旧版没有记录到期时间, 先使用, 同时在后台更新
      expiresAt: Date.now() + 60 * 60 * 1000,
      cookies: parseCookies(cookie.cookie),
      user: isComplete ? (user as Profile) : await fetchProfile(token.access_token)
    },
    isExpired: false
  }
  return true
}

async function run() {
  const db = await open()
  if (db?.objectStoreNames.contains(STORE_NAME)) {
    if (await apply(await readAll(db))) await removeLogin(db)
  }
  db?.close()
  writeLocal('legacy', true)
}

const TIMEOUT = 5000

export async function importLegacy() {
  if (session.value.current || readLocal('legacy')) return
  // 读取失败时照常打开, 下次再试
  await Promise.race([run().catch(() => {}), new Promise(resolve => setTimeout(resolve, TIMEOUT))])
}
