/**
 * ScrollView 替身: 补齐 react-native-web 缺少的拖动 / 惯性事件、下拉刷新、contentOffset 与吸附滚动
 */
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { ScrollView as RNWScrollView, StyleSheet } from 'react-native-web'
import { usePullToRefresh } from './pull-to-refresh'

/** 滚动停止判定间隔 */
const IDLE_MS = 120

const createEvent = node => ({
  nativeEvent: {
    contentOffset: { x: node.scrollLeft, y: node.scrollTop },
    contentSize: { width: node.scrollWidth, height: node.scrollHeight },
    layoutMeasurement: { width: node.offsetWidth, height: node.offsetHeight },
    velocity: { x: 0, y: 0 },
    zoomScale: 1
  },
  persist() {}
})

/** 仅原生有意义的属性, 不传给 DOM */
const omitNativeProps = ({
  alwaysBounceHorizontal,
  alwaysBounceVertical,
  automaticallyAdjustContentInsets,
  automaticallyAdjustKeyboardInsets,
  automaticallyAdjustsScrollIndicatorInsets,
  bounces,
  contentInset,
  contentInsetAdjustmentBehavior,
  decelerationRate,
  directionalLockEnabled,
  disableIntervalMomentum,
  endFillColor,
  indicatorStyle,
  legacyImplementation,
  nestedScrollEnabled,
  overScrollMode,
  removeClippedSubviews,
  scrollIndicatorInsets,
  scrollPerfTag,
  scrollsToTop,
  snapToAlignment,
  snapToEnd,
  snapToStart,
  ...rest
}) => rest

/** 原生 ScrollView 的 overflow 只影响裁切, 在 CSS 中会关闭滚动 */
function getScrollStyle(style) {
  const { overflow, overflowX, overflowY, ...rest } = StyleSheet.flatten(style) || {}
  return rest
}

/**
 * Yoga 会把自动高度的容器限制在可用高度以内, CSS 默认不收缩而直接溢出,
 * 这里让滚动容器的各层父级可收缩, 直到页面根节点或外层滚动容器;
 * 横向容器中的弹性列在 Yoga 中占满行高, 不受 alignItems 影响
 */
function shrinkAncestors(node) {
  let element = node.parentElement
  while (element?.parentElement && !element.hasAttribute('data-scene') && element.id !== 'root') {
    const { overflowY, flexDirection, alignItems } = window.getComputedStyle(element.parentElement)
    if (overflowY === 'auto' || overflowY === 'scroll') return
    const { flexGrow, flexShrink, alignSelf, position } = window.getComputedStyle(element)
    if (
      flexGrow !== '0' &&
      flexDirection.startsWith('row') &&
      alignItems !== 'stretch' &&
      alignSelf === 'auto' &&
      position !== 'absolute'
    ) {
      element.style.alignSelf = 'stretch'
    }
    if (
      flexShrink === '0' &&
      flexDirection.startsWith('column') &&
      position !== 'absolute' &&
      position !== 'fixed'
    ) {
      element.style.flexShrink = '1'
    }
    element = element.parentElement
  }
}

/** 收起键盘 */
function dismissKeyboard() {
  const active = document.activeElement
  if (/^(INPUT|TEXTAREA)$/.test(active?.tagName)) active.blur()
}

export default function ScrollView({
  ref,
  refreshControl,
  contentOffset,
  snapToInterval,
  snapToOffsets,
  onScroll,
  onScrollBeginDrag,
  onScrollEndDrag,
  onMomentumScrollBegin,
  onMomentumScrollEnd,
  keyboardDismissMode,
  children,
  ...props
}) {
  const nodeRef = useRef(null)
  const { horizontal, bounces } = props

  const setRef = useCallback(
    node => {
      nodeRef.current = node
      if (typeof ref === 'function') {
        const cleanup = ref(node)
        if (typeof cleanup === 'function') return cleanup
      } else if (ref) {
        ref.current = node
      }
    },
    [ref]
  )

  const handlers = useRef({})
  handlers.current = {
    onScrollBeginDrag,
    onScrollEndDrag,
    onMomentumScrollBegin,
    onMomentumScrollEnd,
    snapToInterval,
    horizontal,
    keyboardDismissMode
  }

  useLayoutEffect(() => {
    const node = nodeRef.current
    if (node && !horizontal) shrinkAncestors(node)
    if (node && contentOffset) {
      node.scrollLeft = contentOffset.x || 0
      node.scrollTop = contentOffset.y || 0
    }
    // 只对应初始位置
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const node = nodeRef.current
    if (!node) return

    let touching = false
    let dragging = false
    let timer = null

    const settle = () => {
      timer = null
      if (touching) return
      const { snapToInterval: interval, horizontal: isHorizontal } = handlers.current
      if (interval) {
        const key = isHorizontal ? 'scrollLeft' : 'scrollTop'
        const target = Math.round(node[key] / interval) * interval
        const max = isHorizontal
          ? node.scrollWidth - node.clientWidth
          : node.scrollHeight - node.clientHeight
        if (Math.abs(node[key] - target) > 1 && target < max) {
          node.scrollTo({ [isHorizontal ? 'left' : 'top']: target, behavior: 'smooth' })
          return
        }
      }
      handlers.current.onMomentumScrollEnd?.(createEvent(node))
    }
    const schedule = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(settle, IDLE_MS)
    }

    const handleTouchStart = () => {
      touching = true
      dragging = false
    }
    const handleScroll = event => {
      if (event.target !== node) return
      if (touching && !dragging) {
        dragging = true
        // react-native-web 在任意滚动时都会收起键盘, 包括聚焦后自动滚动到输入框
        if (handlers.current.keyboardDismissMode === 'on-drag') dismissKeyboard()
        handlers.current.onScrollBeginDrag?.(createEvent(node))
      }
      schedule()
    }
    const handleTouchEnd = event => {
      if (event.touches.length) return
      touching = false
      if (!dragging) return
      dragging = false
      handlers.current.onScrollEndDrag?.(createEvent(node))
      handlers.current.onMomentumScrollBegin?.(createEvent(node))
      schedule()
    }

    const passive = { passive: true }
    node.addEventListener('touchstart', handleTouchStart, passive)
    node.addEventListener('touchend', handleTouchEnd, passive)
    node.addEventListener('touchcancel', handleTouchEnd, passive)
    node.addEventListener('scroll', handleScroll, passive)
    return () => {
      if (timer) clearTimeout(timer)
      node.removeEventListener('touchstart', handleTouchStart)
      node.removeEventListener('touchend', handleTouchEnd)
      node.removeEventListener('touchcancel', handleTouchEnd)
      node.removeEventListener('scroll', handleScroll)
    }
  }, [])

  // react-native-web 在滚动停止后会再派发一次事件, 位置与尺寸都没有变化时原生不会派发
  const lastScroll = useRef('')
  const handleScroll = event => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent
    const key = [
      contentOffset.x,
      contentOffset.y,
      contentSize.width,
      contentSize.height,
      layoutMeasurement.width,
      layoutMeasurement.height
    ].join()
    if (key === lastScroll.current) return
    lastScroll.current = key
    onScroll(event)
  }

  const indicator = usePullToRefresh(nodeRef, horizontal ? null : refreshControl)

  return (
    <RNWScrollView
      {...omitNativeProps(props)}
      ref={setRef}
      style={[
        getScrollStyle(props.style),
        horizontal ? styles.horizontal : styles.vertical,
        bounces === false && styles.noBounce
      ]}
      scrollEventThrottle={props.scrollEventThrottle || 16}
      onScroll={typeof onScroll === 'function' ? handleScroll : onScroll}
    >
      {children}
      {indicator}
    </RNWScrollView>
  )
}

const styles = StyleSheet.create({
  // 到达边缘后不把滚动传给外层, 与原生嵌套滚动一致
  vertical: { overscrollBehaviorY: 'contain' },
  // 列表项内的横向容器数量多且大多不溢出, 不为每个容器单独建立合成层
  horizontal: { overscrollBehaviorX: 'contain', transform: 'none' },
  noBounce: { overscrollBehavior: 'none' }
})
