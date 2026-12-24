/**
 * react-native-gesture-handler 每绑定一个手势会多次读取 display, 与样式写入交替进行时反复触发强制样式计算;
 * display 由 react-native-web 的类名与行内样式决定, 相同组合只计算一次
 */
export * from '../../node_modules/react-native-gesture-handler/lib/module/web/utils'

const cache = new Map()

export function hasDisplayContents(view) {
  const inline = view.style.display
  if (inline) return inline === 'contents'
  const key = view.getAttribute('class') || ''
  let result = cache.get(key)
  if (result === undefined) {
    result = window.getComputedStyle(view).display === 'contents'
    // 未插入文档的元素 display 为空
    if (view.isConnected) cache.set(key, result)
  }
  return result
}
