/**
 * 读取屏幕安全区 (刘海、灵动岛、底部横条)
 */
let probe = null

function getProbe() {
  if (!probe) {
    probe = document.createElement('div')
    probe.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
    document.documentElement.appendChild(probe)
  }
  return probe
}

export function getInsets() {
  const style = window.getComputedStyle(getProbe())
  return {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0
  }
}

/** 是否从主屏幕打开 */
export const isStandalone = () =>
  window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches

/** 底部横条区域的高度 (竖屏) */
const HOME_INDICATOR_HEIGHT = 34

/** 全面屏 iPhone 的长宽比大于 2, 带实体 Home 键的机型为 16:9 */
const hasHomeIndicator = () => {
  const { width, height } = window.screen
  return Math.max(width, height) / Math.min(width, height) > 2
}

/** 页面底边需要为横条留出的高度; iOS 冷启动时安全区可能还是 0, 全面屏机型使用固定值 */
export function getHomeIndicatorHeight() {
  if (!isStandalone()) return 0
  return hasHomeIndicator() ? HOME_INDICATOR_HEIGHT : getInsets().bottom
}
