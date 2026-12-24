/**
 * 视口行为: 禁止整页滚动与双指缩放, 并派发键盘事件
 */
import { emitKeyboard } from './keyboard'

/** 软键盘最小高度, 小于此值视为工具栏变化 */
const KEYBOARD_MIN_HEIGHT = 120

document.addEventListener('gesturestart', event => event.preventDefault())

const viewport = window.visualViewport
if (viewport) {
  let shownHeight = 0
  const handleResize = () => {
    const height = Math.round(window.innerHeight - viewport.height)
    const active = document.activeElement
    const editing = !!active && /^(INPUT|TEXTAREA)$/.test(active.tagName)
    const next = editing && height > KEYBOARD_MIN_HEIGHT ? height : 0
    if (next === shownHeight) return
    shownHeight = next
    emitKeyboard(next)
  }
  viewport.addEventListener('resize', handleResize)
}

// iOS 弹出键盘时会把整个文档往上推, 收起后不一定复位
window.addEventListener('scroll', () => {
  if (window.scrollY !== 0 && !document.activeElement?.matches?.('input, textarea')) {
    window.scrollTo(0, 0)
  }
})
document.addEventListener('focusout', () => {
  setTimeout(() => {
    if (!document.activeElement?.matches?.('input, textarea')) window.scrollTo(0, 0)
  }, 50)
})
