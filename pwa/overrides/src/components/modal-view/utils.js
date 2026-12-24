/**
 * 网页的可用高度不含状态栏, 输入时弹窗需要多上移一段, 与键盘的相对位置才和 App 一致
 */
export { getOpacity, getPosition, getScale } from '@upstream/components/modal-view/utils'

/** 状态栏最大高度, 超出时视为浏览器工具栏或桌面窗口 */
const STATUS_BAR_MAX_HEIGHT = 80

export function getFocusMargin(windowHeight, ratio) {
  const inset = window.screen.height - windowHeight
  const statusBar = inset > 0 && inset <= STATUS_BAR_MAX_HEIGHT ? inset : 0
  return -Math.floor((windowHeight + statusBar) * ratio) - statusBar
}
