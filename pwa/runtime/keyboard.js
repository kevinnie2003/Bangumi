/**
 * 软键盘事件中心, 由 viewport.js 派发, shims/react-native 的 Keyboard 消费
 */
const listeners = new Map()

export function addKeyboardListener(type, listener) {
  if (!listeners.has(type)) listeners.set(type, new Set())
  listeners.get(type).add(listener)
  return {
    remove() {
      listeners.get(type).delete(listener)
    }
  }
}

let visible = false
let lastHeight = 0

export const isKeyboardVisible = () => visible

/** 派发键盘高度变化, 0 表示收起 */
export function emitKeyboard(height) {
  visible = height > 0
  const { innerWidth: width, innerHeight } = window
  const event = {
    duration: 250,
    easing: 'keyboard',
    startCoordinates: {
      screenX: 0,
      screenY: innerHeight - lastHeight,
      width,
      height: lastHeight
    },
    endCoordinates: {
      screenX: 0,
      screenY: innerHeight - height,
      width,
      height
    }
  }
  lastHeight = height
  const emit = type => listeners.get(type)?.forEach(listener => listener(event))
  emit('keyboardWillChangeFrame')
  emit(visible ? 'keyboardWillShow' : 'keyboardWillHide')
  emit(visible ? 'keyboardDidShow' : 'keyboardDidHide')
  emit('keyboardDidChangeFrame')
}

const GESTURE_EVENT = /^(touch|pointer|mouse|click|key)/

/** 当前是否处于手势回调内 (包括其中的微任务) */
const isInGesture = () => GESTURE_EVENT.test(window.event?.type || '')

let holder = null
let holdTimer = 0

/**
 * 在手势回调内先弹出键盘
 *  - iOS 忽略手势回调以外的 focus(), 但键盘已弹出时允许切换到其他输入框
 *  - 目标输入框需要延迟聚焦时, 先聚焦占位输入框, 超时未被接管则收起
 */
export function holdKeyboard(timeout = 1500) {
  if (!isInGesture()) return
  if (!holder) {
    holder = document.createElement('input')
    holder.tabIndex = -1
    holder.setAttribute('aria-hidden', 'true')
    holder.style.cssText =
      'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none'
    document.body.appendChild(holder)
  }
  holder.focus({ preventScroll: true })
  clearTimeout(holdTimer)
  holdTimer = setTimeout(() => holder.blur(), timeout)
}
