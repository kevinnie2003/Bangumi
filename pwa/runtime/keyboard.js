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
