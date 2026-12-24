/**
 * Service Worker
 *  - 构建时写入版本号与预缓存清单 (scripts/build.mjs)
 *  - 应用外壳离线可用; 接口转发一律不经过缓存
 */
const VERSION = '__VERSION__'
const PRECACHE = self.__PRECACHE__ || []

const SHELL_CACHE = `shell-${VERSION}`
const ASSET_CACHE = 'assets-v1'
const ASSET_LIMIT = 400

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then(cache => cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => {
        const shells = keys.filter(key => key.startsWith('shell-') && key !== SHELL_CACHE)
        // 保留上一个版本: 仍打开着的旧页面还会按需加载旧分包
        return Promise.all(shells.slice(0, -1).map(key => caches.delete(key)))
      })
      .then(() => self.clients.claim())
  )
})

async function trim(cache) {
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - ASSET_LIMIT)).map(i => cache.delete(i)))
}

/** 带哈希的静态资源: 命中缓存直接返回 */
async function cacheFirst(request) {
  const matched = await caches.match(request, { ignoreVary: true })
  if (matched) return matched

  const response = await fetch(request)
  // 部署后旧分包已不存在时会得到 index.html
  const isHtml = (response.headers.get('content-type') || '').includes('text/html')
  if (response.ok && !isHtml) {
    const cache = await caches.open(ASSET_CACHE)
    await cache.put(request, response.clone())
    trim(cache)
  }
  return response
}

/** 页面: 优先网络, 超时或离线时用缓存 */
async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE)
  const fallback = () => cache.match('/')
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
    ])
    return response.ok ? response : (await fallback()) || response
  } catch (error) {
    const matched = await fallback()
    if (matched) return matched
    return fetch(request)
  }
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // next/ 为 webapp/ 的页面, 有自己的 Service Worker
  if (/^\/(_proxy|_image|_frame|next)\/|^\/_(auth|ics)/.test(url.pathname)) return

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request))
  } else if (/^\/(_expo|assets|icons)\//.test(url.pathname)) {
    event.respondWith(cacheFirst(request))
  }
})
