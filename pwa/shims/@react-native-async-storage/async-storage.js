/**
 * AsyncStorage 替身: 存放在 IndexedDB (localStorage 只有 5MB, 装不下番组数据)
 */
const DB_NAME = 'bangumi-pwa'
const STORE_NAME = 'async-storage'

let database = null

function openDatabase() {
  if (!database) {
    const connection = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME)
      request.onsuccess = () => {
        // 系统回收连接后 (iOS 长时间处于后台) 下次重新打开
        request.result.onclose = () => discard(connection)
        resolve(request.result)
      }
      request.onerror = () => reject(request.error)
    })
    database = connection
  }
  return database
}

/** 弃用失效的连接, 已经重新打开时保留新连接 */
function discard(connection) {
  if (database === connection) database = null
}

async function execute(connection, mode, operate) {
  const db = await connection
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode)
    const result = operate(transaction.objectStore(STORE_NAME))
    transaction.oncomplete = () => resolve(result())
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

/** 连接中断时重新打开并重试一次, 各操作重复执行的结果一致 */
async function run(mode, operate, retry = true) {
  const connection = openDatabase()
  try {
    return await execute(connection, mode, operate)
  } catch (error) {
    discard(connection)
    if (!retry || error?.name === 'QuotaExceededError') throw error
    return run(mode, operate, false)
  }
}

const AsyncStorage = {
  getItem: key =>
    run('readonly', store => {
      const request = store.get(key)
      return () => request.result ?? null
    }),
  setItem: (key, value) =>
    run('readwrite', store => {
      store.put(String(value), key)
      return () => undefined
    }),
  removeItem: key =>
    run('readwrite', store => {
      store.delete(key)
      return () => undefined
    }),
  clear: () =>
    run('readwrite', store => {
      store.clear()
      return () => undefined
    }),
  getAllKeys: () =>
    run('readonly', store => {
      const request = store.getAllKeys()
      return () => request.result
    }),
  multiGet: keys =>
    run('readonly', store => {
      const requests = keys.map(key => [key, store.get(key)])
      return () => requests.map(([key, request]) => [key, request.result ?? null])
    }),
  multiSet: pairs =>
    run('readwrite', store => {
      pairs.forEach(([key, value]) => store.put(String(value), key))
      return () => undefined
    }),
  multiRemove: keys =>
    run('readwrite', store => {
      keys.forEach(key => store.delete(key))
      return () => undefined
    })
}

export default AsyncStorage
