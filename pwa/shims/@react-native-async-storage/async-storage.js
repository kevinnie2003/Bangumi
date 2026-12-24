/**
 * AsyncStorage 替身: 存放在 IndexedDB (localStorage 只有 5MB, 装不下番组数据)
 */
const DB_NAME = 'bangumi-pwa'
const STORE_NAME = 'async-storage'

let database = null

function openDatabase() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME)
      request.onsuccess = () => {
        // 系统回收连接后 (iOS 长时间处于后台) 下次重新打开
        request.result.onclose = () => {
          database = null
        }
        resolve(request.result)
      }
      request.onerror = () => {
        database = null
        reject(request.error)
      }
    })
  }
  return database
}

async function run(mode, operate, retry = true) {
  const db = await openDatabase()
  let transaction
  try {
    transaction = db.transaction(STORE_NAME, mode)
  } catch (error) {
    if (!retry) throw error
    database = null
    return run(mode, operate, false)
  }
  return new Promise((resolve, reject) => {
    const result = operate(transaction.objectStore(STORE_NAME))
    transaction.oncomplete = () => resolve(result())
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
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
