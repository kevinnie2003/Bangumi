/**
 * 用系统浏览器打开网页, 或唤起其他 App
 *  - iOS 只放行由点按触发且间隔很短的新窗口, 被拦截时改为弹出对话框, 由用户点「打开」
 */
import { Alert } from './dialog'

/** iOS 允许新窗口距离点按的最长时间 */
const GESTURE_FORWARD_MS = 1000

/** 等待页面被系统浏览器或其他 App 遮挡的时间 */
const LEAVE_MS = 500
const LEAVE_APP_MS = 1500

let lastGesture = -Infinity
for (const type of ['pointerup', 'touchend', 'click']) {
  window.addEventListener(
    type,
    event => {
      if (event.isTrusted) lastGesture = performance.now()
    },
    true
  )
}

const isInGesture = () =>
  !!window.event?.isTrusted && /^(pointerup|touchend|mouseup|click)$/.test(window.event.type)

/** 页面是否在限定时间内失去焦点或转入后台 */
const waitForLeave = ms =>
  new Promise(resolve => {
    const finish = left => {
      clearTimeout(timer)
      window.removeEventListener('blur', handleLeave)
      window.removeEventListener('pagehide', handleLeave)
      document.removeEventListener('visibilitychange', handleVisibility)
      resolve(left)
    }
    const handleLeave = () => finish(true)
    const handleVisibility = () => document.hidden && finish(true)
    const timer = setTimeout(() => finish(document.hidden), ms)
    window.addEventListener('blur', handleLeave)
    window.addEventListener('pagehide', handleLeave)
    document.addEventListener('visibilitychange', handleVisibility)
  })

const openWindow = url => {
  const opened = window.open(url, '_blank')
  try {
    if (opened) opened.opener = null
  } catch {}
  return !!opened
}

const readable = url => {
  try {
    return decodeURI(url)
  } catch {
    return url
  }
}

/** 用系统浏览器打开网页 */
export async function openWebURL(url) {
  const inGesture = isInGesture()
  if (openWindow(url) || inGesture) return

  // 主屏幕应用里打开成功时也可能没有返回值, 以页面是否被遮挡为准
  if (performance.now() - lastGesture <= GESTURE_FORWARD_MS && (await waitForLeave(LEAVE_MS))) {
    return
  }

  const text = readable(url)
  Alert.alert(
    '打开网页',
    text.length > 120 ? `${text.slice(0, 120)}…` : text,
    [
      { text: '取消', style: 'cancel' },
      { text: '打开', onPress: () => openWindow(url) }
    ],
    { dismissOnHide: true }
  )
}

/** 未安装 App 时可替代的网页 */
const getFallbackURL = url => {
  const keyword = url.match(/^bilibili:\/\/search\?keyword=([^&]+)/i)?.[1]
  return keyword ? `https://search.bilibili.com/all?keyword=${keyword}` : ''
}

/** 唤起其他 App, 没有离开当前页面时视为未安装 */
export async function openAppURL(url) {
  const leave = waitForLeave(LEAVE_APP_MS)
  window.location.href = url
  if (await leave) return

  const fallback = getFallbackURL(url)
  if (!fallback) throw new Error(`Unable to open URL: ${url.split(':')[0]}`)
  await openWebURL(fallback)
}
