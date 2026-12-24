/**
 * expo-screen-orientation 替身: 只反映当前方向, iOS 网页无法锁定方向
 */
export const Orientation = {
  UNKNOWN: 0,
  PORTRAIT_UP: 1,
  PORTRAIT_DOWN: 2,
  LANDSCAPE_LEFT: 3,
  LANDSCAPE_RIGHT: 4
}

export const OrientationLock = {
  DEFAULT: 0,
  ALL: 1,
  PORTRAIT: 2,
  PORTRAIT_UP: 3,
  PORTRAIT_DOWN: 4,
  LANDSCAPE: 5,
  LANDSCAPE_LEFT: 6,
  LANDSCAPE_RIGHT: 7,
  OTHER: 8,
  UNKNOWN: 9
}

const query = window.matchMedia('(orientation: landscape)')
const listeners = new Set()

const getOrientation = () =>
  query.matches && Math.min(window.screen.width, window.screen.height) < 1100 && isTouch()
    ? Orientation.LANDSCAPE_LEFT
    : Orientation.PORTRAIT_UP

/** 桌面浏览器窗口通常是横的, 仍按竖屏布局 */
const isTouch = () => navigator.maxTouchPoints > 0

query.addEventListener('change', () => {
  listeners.forEach(listener =>
    listener({ orientationLock: OrientationLock.ALL, orientationInfo: { orientation: getOrientation() } })
  )
})

export const getOrientationAsync = async () => getOrientation()
export const getOrientationLockAsync = async () => OrientationLock.ALL
export const supportsOrientationLockAsync = async () => false
export const lockAsync = async () => {}
export const unlockAsync = async () => {}
export const lockPlatformAsync = async () => {}

export function addOrientationChangeListener(listener) {
  listeners.add(listener)
  return { remove: () => listeners.delete(listener) }
}
export const removeOrientationChangeListener = subscription => subscription.remove()
export const removeOrientationChangeListeners = () => listeners.clear()
