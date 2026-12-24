/**
 * 视口行为: 禁止整页滚动与双指缩放, 并派发键盘事件
 */
import { emitKeyboard } from './keyboard'

/** 软键盘最小高度, 小于此值视为工具栏变化 */
const KEYBOARD_MIN_HEIGHT = 120

document.addEventListener('gesturestart', event => event.preventDefault())

const isEditing = () => !!document.activeElement?.matches?.('input, textarea')

const viewport = window.visualViewport

/** iOS 弹出键盘时按聚焦瞬间的位置平移页面, 输入框随 App 布局上移后不再需要平移 */
function restorePan() {
  if (!isEditing() || (viewport.offsetTop <= 0 && window.scrollY <= 0)) return
  const { bottom } = document.activeElement.getBoundingClientRect()
  if (bottom + window.scrollY <= viewport.height) window.scrollTo(0, 0)
}

if (viewport) {
  let shownHeight = 0
  const handleResize = () => {
    const height = Math.round(window.innerHeight - viewport.height)
    const next = isEditing() && height > KEYBOARD_MIN_HEIGHT ? height : 0
    if (next === shownHeight) return
    shownHeight = next
    emitKeyboard(next)
    if (next) [0, 100, 300, 600].forEach(delay => setTimeout(restorePan, delay))
  }
  viewport.addEventListener('resize', handleResize)
  viewport.addEventListener('scroll', restorePan)
}

// iOS 弹出键盘时会把整个文档往上推, 收起后不一定复位
window.addEventListener('scroll', () => {
  if (window.scrollY !== 0 && !isEditing()) {
    window.scrollTo(0, 0)
  }
})
document.addEventListener('focusout', () => {
  setTimeout(() => {
    if (!isEditing()) window.scrollTo(0, 0)
  }, 50)
})
