/** 应用文件离线可用, 接口与图片不经过缓存; 版本与清单由 scripts/precache.mjs 写入 */
const VERSION = '__VERSION__'
const PRECACHE = []

const CACHE = `web-${VERSION}`

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(cache => cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(async keys => {
      await Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))
      await self.clients.claim()
      if (keys.some(key => key.startsWith('shell-'))) replaceLegacy()
    })
  )
})

/** 由本版本打开的页面会发来消息 */
const known = new Set()

self.addEventListener('message', event => {
  if (event.source) known.add(event.source.id)
})

/** 网络较慢时旧版 (缓存名以 shell- 开头) 可能从缓存打开, 重新载入为当前版本 */
async function replaceLegacy() {
  const clients = await self.clients.matchAll({ type: 'window' })
  clients.filter(({ id }) => !known.has(id)).forEach(client => client.navigate('/').catch(() => {}))
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const { origin, pathname } = new URL(request.url)
  const scope = new URL(self.registration.scope)
  if (origin !== scope.origin || !pathname.startsWith(scope.pathname)) return
  // 转发与登录口令由 Worker 处理
  if (/^\/_(proxy|image|frame|auth|ics)/.test(pathname)) return

  const target = request.mode === 'navigate' ? scope.href : request
  event.respondWith(
    caches
      .open(CACHE)
      .then(cache => cache.match(target, { ignoreVary: true, ignoreSearch: true }))
      .then(cached => cached || fetch(request))
  )
})
