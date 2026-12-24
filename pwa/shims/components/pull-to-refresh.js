/**
 * 下拉刷新: 在滚动容器顶部继续下拉时位移内容并显示指示器, 手感参照 UIRefreshControl
 */
import { useEffect, useRef } from 'react'
import { ActivityIndicator, Text, View } from 'react-native-web'

/** 触发刷新的位移 */
const THRESHOLD = 72

/** 刷新中内容停留的位移 */
const HOLD = 56

/** 阻尼: 位移越大越难拉动 */
const damp = distance => (distance * 0.55) / (1 + distance / 600)

const TRANSITION = 'transform .28s cubic-bezier(.32,.72,0,1)'

/** 绑定手势并返回指示器元素 (放在内容容器内, 随内容一起下移), 没有 refreshControl 时不做任何事 */
export function usePullToRefresh(nodeRef, refreshControl) {
  const props = refreshControl?.props
  const enabled = !!props?.onRefresh && props.enabled !== false
  const refreshing = !!props?.refreshing

  const indicatorRef = useRef(null)
  const latest = useRef({})
  latest.current = { refreshing, onRefresh: props?.onRefresh }

  /** 由手势触发的刷新才需要把内容停留在下方 */
  const pulled = useRef(false)

  const move = useRef((distance, animated) => {
    const content = nodeRef.current?.getInnerViewNode?.()
    if (content) {
      content.style.transition = animated ? TRANSITION : 'none'
      content.style.transform = distance ? `translateY(${distance}px)` : ''
    }
    const indicator = indicatorRef.current
    if (indicator) {
      indicator.style.transition = animated ? 'opacity .28s' : 'none'
      indicator.style.opacity = String(Math.min(distance / HOLD, 1))
    }
  }).current

  useEffect(() => {
    const node = nodeRef.current
    if (!node || !enabled) return

    let startX = 0
    let startY = 0
    let distance = 0
    let state = 'idle'

    const handleStart = event => {
      state = 'idle'
      if (event.touches.length !== 1 || node.scrollTop > 0 || latest.current.refreshing) return
      startX = event.touches[0].clientX
      startY = event.touches[0].clientY
      distance = 0
      state = 'ready'
    }

    const handleMove = event => {
      if (state === 'idle') return
      const dx = event.touches[0].clientX - startX
      const dy = event.touches[0].clientY - startY
      if (state === 'ready') {
        if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return
        // 横向或向上滑动交还给原生滚动; 嵌套滚动由内层先处理
        if (dy <= 0 || Math.abs(dx) > dy || node.scrollTop > 0 || event.defaultPrevented) {
          state = 'idle'
          return
        }
        state = 'pulling'
        startY = event.touches[0].clientY
      }
      if (event.cancelable) event.preventDefault()
      distance = damp(Math.max(0, event.touches[0].clientY - startY))
      move(distance, false)
    }

    const handleEnd = () => {
      if (state !== 'pulling') return
      state = 'idle'
      if (distance < THRESHOLD) {
        move(0, true)
        return
      }
      pulled.current = true
      move(HOLD, true)
      latest.current.onRefresh?.()
      // onRefresh 可能同步完成或被节流忽略, 此时 refreshing 不会变化
      setTimeout(() => {
        if (pulled.current && !latest.current.refreshing) {
          pulled.current = false
          move(0, true)
        }
      }, 600)
    }

    node.addEventListener('touchstart', handleStart, { passive: true })
    node.addEventListener('touchmove', handleMove, { passive: false })
    node.addEventListener('touchend', handleEnd)
    node.addEventListener('touchcancel', handleEnd)
    return () => {
      node.removeEventListener('touchstart', handleStart)
      node.removeEventListener('touchmove', handleMove)
      node.removeEventListener('touchend', handleEnd)
      node.removeEventListener('touchcancel', handleEnd)
    }
  }, [enabled, move, nodeRef])

  useEffect(() => {
    if (refreshing || !pulled.current) return
    pulled.current = false
    move(0, true)
  }, [move, refreshing])

  if (!enabled) return null

  return (
    <View
      ref={indicatorRef}
      pointerEvents='none'
      style={{
        position: 'absolute',
        zIndex: 1,
        top: (props.progressViewOffset || 0) - HOLD,
        left: 0,
        right: 0,
        height: HOLD,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: 0
      }}
    >
      <ActivityIndicator color={props.tintColor || '#999'} size='small' />
      {!!props.title && (
        <Text style={{ marginTop: 6, fontSize: 11, color: props.titleColor || props.tintColor || '#999' }}>
          {props.title}
        </Text>
      )}
    </View>
  )
}
