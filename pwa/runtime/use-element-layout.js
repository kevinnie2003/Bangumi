/**
 * onLayout 的实现 (替换 react-native-web 的 modules/useElementLayout)
 *  - 原实现为每个元素单独开定时器并各自触发布局计算, 打开页面或切换标签时会有数百个
 *  - 这里在布局完成时统一测量, 再一次性派发, 由此引起的更新合并为一次渲染
 */
import { useLayoutEffect } from 'react'

const HANDLER = '__reactLayoutHandler'

/** 内容区左上角相对页面的位置, 计入各层滚动距离 */
function getContentOrigin(node, cache) {
  if (!node || node.nodeType !== 1) return { left: -window.scrollX, top: -window.scrollY }
  let origin = cache.get(node)
  if (!origin) {
    const parent = getContentOrigin(node.offsetParent, cache)
    origin = {
      left: parent.left + node.offsetLeft + node.clientLeft - node.scrollLeft,
      top: parent.top + node.offsetTop + node.clientTop - node.scrollTop
    }
    cache.set(node, origin)
  }
  return origin
}

function getPosition(node, cache) {
  const origin = getContentOrigin(node.offsetParent, cache)
  return { left: origin.left + node.offsetLeft, top: origin.top + node.offsetTop }
}

function measure(node, cache) {
  const { left, top } = getPosition(node, cache)
  const parent = getPosition(node.parentNode, cache)
  return {
    x: left - parent.left,
    y: top - parent.top,
    width: node.offsetWidth,
    height: node.offsetHeight,
    left,
    top
  }
}

let pending = new Map()

function flush() {
  const layouts = pending
  pending = new Map()
  const timeStamp = Date.now()
  layouts.forEach((layout, target) => {
    if (target.isConnected) target[HANDLER]?.({ nativeEvent: { layout, target }, timeStamp })
  })
}

const observer = new ResizeObserver(entries => {
  const cache = new Map()
  if (!pending.size) setTimeout(flush, 0)
  entries.forEach(({ target }) => {
    if (target.isConnected && target.parentNode?.nodeType === 1) {
      // 重新插入以保持最近一次变化的顺序
      pending.delete(target)
      pending.set(target, measure(target, cache))
    }
  })
})

export default function useElementLayout(ref, onLayout) {
  useLayoutEffect(() => {
    if (ref.current) ref.current[HANDLER] = onLayout
  }, [ref, onLayout])

  const enabled = typeof onLayout === 'function'
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || !enabled) return undefined
    observer.observe(node)
    return () => observer.unobserve(node)
  }, [ref, enabled])
}
