/**
 * 注册 Service Worker, 并申请持久化存储避免登录状态被系统清理
 */
export function registerServiceWorker() {
  if (process.env.NODE_ENV !== 'production') return

  navigator.storage?.persist?.().catch(() => {})
  if (!('serviceWorker' in navigator)) return

  const register = () =>
    navigator.serviceWorker.register('/sw.js').then(
      registration => {
        // 从后台切回时检查新版本, 新资源在下次冷启动时生效
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => {})
        })
      },
      error => console.warn('Service Worker 注册失败:', error)
    )
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register)
}
