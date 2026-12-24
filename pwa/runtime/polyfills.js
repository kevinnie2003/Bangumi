/**
 * 上游依赖的 React Native 全局变量
 */
const root = globalThis

if (typeof root.global === 'undefined') root.global = root
if (typeof root.setImmediate === 'undefined') {
  root.setImmediate = (callback, ...args) => setTimeout(callback, 0, ...args)
  root.clearImmediate = id => clearTimeout(id)
}

// iOS Safari 至今没有 requestIdleCallback
if (typeof root.requestIdleCallback === 'undefined') {
  root.requestIdleCallback = callback => {
    const start = Date.now()
    return setTimeout(() => {
      callback({
        didTimeout: false,
        timeRemaining: () => Math.max(0, 50 - (Date.now() - start))
      })
    }, 1)
  }
  root.cancelIdleCallback = id => clearTimeout(id)
}
