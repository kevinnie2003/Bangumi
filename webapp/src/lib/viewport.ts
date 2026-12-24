/** 视口: 禁止整页滚动与缩放, 并把键盘高度写入 --keyboard */
import { signal } from '@preact/signals'
import { readLocal, writeLocal } from './store'

const KEYBOARD_MIN_HEIGHT = 120

export const keyboardHeight = signal(0)

const isEditing = () => !!document.activeElement?.matches('input, textarea')

const setHeight = (height: number) => {
  if (keyboardHeight.value === height) return
  keyboardHeight.value = height
  document.documentElement.style.setProperty('--keyboard', `${height}px`)
}

/** iOS 聚焦时会平移整个页面, 输入框已随键盘上移时不需要平移 */
function restorePan() {
  if (window.scrollY > 0 || (window.visualViewport?.offsetTop || 0) > 0) window.scrollTo(0, 0)
}

export function setupViewport() {
  document.addEventListener('gesturestart', event => event.preventDefault())

  const viewport = window.visualViewport
  if (!viewport) return

  const measure = () => {
    const height = Math.round(window.innerHeight - viewport.height)
    const isShown = isEditing() && height > KEYBOARD_MIN_HEIGHT
    setHeight(isShown ? height : 0)
    if (isShown) {
      writeLocal('keyboard', height)
      ;[0, 100, 300].forEach(delay => setTimeout(restorePan, delay))
    }
  }
  viewport.addEventListener('resize', measure)
  viewport.addEventListener('scroll', () => isEditing() && restorePan())

  // 键盘弹出需要时间, 先按上次的高度移动输入框
  document.addEventListener('focusin', event => {
    if (!(event.target as Element).closest('[data-follow-keyboard]')) return
    const height = readLocal<number>('keyboard')
    if (!height) return
    setHeight(height)
    setTimeout(measure, 900)
  })
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (isEditing()) return
      setHeight(0)
      window.scrollTo(0, 0)
    }, 50)
  })
}
