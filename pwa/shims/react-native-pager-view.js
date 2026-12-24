/**
 * react-native-pager-view 替身: 用 CSS scroll-snap 实现横向翻页, 手势与惯性由浏览器原生处理
 */
import { Children, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native-web'

/** 滚动停止判定间隔 */
const IDLE_MS = 90

export default function PagerView({
  ref,
  style,
  initialPage = 0,
  scrollEnabled = true,
  onPageScroll,
  onPageSelected,
  onPageScrollStateChanged,
  children
}) {
  const nodeRef = useRef(null)
  const pages = Children.toArray(children)

  const handlers = useRef({})
  handlers.current = { onPageScroll, onPageSelected, onPageScrollStateChanged, count: pages.length }

  const state = useRef({ page: initialPage, status: 'idle', width: 0, target: null }).current

  const setStatus = useCallback(
    status => {
      if (state.status === status) return
      state.status = status
      handlers.current.onPageScrollStateChanged?.({ nativeEvent: { pageScrollState: status } })
    },
    [state]
  )

  const select = useCallback(
    page => {
      if (state.page === page) return
      state.page = page
      handlers.current.onPageSelected?.({ nativeEvent: { position: page } })
    },
    [state]
  )

  const emitScroll = useCallback(() => {
    const node = nodeRef.current
    if (!node || !node.clientWidth) return
    const max = Math.max(handlers.current.count - 1, 0)
    const progress = Math.min(Math.max(node.scrollLeft / node.clientWidth, 0), max)
    const position = Math.floor(progress + 0.0005)
    handlers.current.onPageScroll?.({
      nativeEvent: { position, offset: Math.max(progress - position, 0) }
    })
  }, [])

  const goTo = useCallback(
    (page, animated) => {
      const node = nodeRef.current
      if (!node) return
      const left = page * node.clientWidth
      if (Math.abs(node.scrollLeft - left) < 1) {
        select(page)
        return
      }
      state.target = page
      if (animated) setStatus('settling')
      node.scrollTo({ left, behavior: animated ? 'smooth' : 'instant' })
      if (!animated) {
        state.target = null
        select(page)
        emitScroll()
      }
    },
    [emitScroll, select, setStatus, state]
  )

  useImperativeHandle(
    ref,
    () => ({
      setPage: page => goTo(page, true),
      setPageWithoutAnimation: page => goTo(page, false),
      setScrollEnabled(enabled) {
        if (nodeRef.current) nodeRef.current.style.overflowX = enabled ? 'auto' : 'hidden'
      }
    }),
    [goTo]
  )

  // 首次布局与旋转屏幕后, 对齐到当前页
  useLayoutEffect(() => {
    const node = nodeRef.current
    const align = () => {
      if (!node.clientWidth || node.clientWidth === state.width) return
      state.width = node.clientWidth
      node.scrollLeft = state.page * node.clientWidth
    }
    align()
    const observer = new ResizeObserver(align)
    observer.observe(node)
    return () => observer.disconnect()
  }, [state])

  useEffect(() => {
    const node = nodeRef.current
    let touching = false
    let timer = null

    const settle = () => {
      if (touching || !node.clientWidth) return
      state.target = null
      select(Math.round(node.scrollLeft / node.clientWidth))
      setStatus('idle')
    }
    const handleScroll = event => {
      if (event.target !== node || node.clientWidth !== state.width) return
      if (touching) setStatus('dragging')
      emitScroll()
      if (timer) clearTimeout(timer)
      timer = setTimeout(settle, IDLE_MS)
    }
    const handleTouchStart = () => {
      touching = true
      state.target = null
    }
    const handleTouchEnd = event => {
      if (event.touches.length) return
      touching = false
      if (state.status === 'dragging') setStatus('settling')
      if (timer) clearTimeout(timer)
      timer = setTimeout(settle, IDLE_MS)
    }

    const passive = { passive: true }
    node.addEventListener('scroll', handleScroll, passive)
    node.addEventListener('touchstart', handleTouchStart, passive)
    node.addEventListener('touchend', handleTouchEnd, passive)
    node.addEventListener('touchcancel', handleTouchEnd, passive)
    return () => {
      if (timer) clearTimeout(timer)
      node.removeEventListener('scroll', handleScroll)
      node.removeEventListener('touchstart', handleTouchStart)
      node.removeEventListener('touchend', handleTouchEnd)
      node.removeEventListener('touchcancel', handleTouchEnd)
    }
  }, [emitScroll, select, setStatus, state])

  return (
    <View style={[styles.container, style]}>
      <View ref={nodeRef} style={[styles.scroller, !scrollEnabled && styles.disabled]}>
        {pages.map((child, index) => (
          <View key={child?.key ?? index} style={styles.page}>
            {child}
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden' },
  scroller: {
    position: 'absolute',
    inset: 0,
    flexDirection: 'row',
    overflowX: 'auto',
    overflowY: 'hidden',
    overscrollBehaviorX: 'contain',
    scrollSnapType: 'x mandatory',
    scrollbarWidth: 'none'
  },
  disabled: { overflowX: 'hidden' },
  page: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: '100%',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    scrollSnapAlign: 'start',
    scrollSnapStop: 'always'
  }
})

export { PagerView }
