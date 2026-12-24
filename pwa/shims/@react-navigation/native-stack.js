/**
 * @react-navigation/native-stack 替身
 *  - 路由逻辑仍由 @react-navigation 的 StackRouter 负责, 这里只实现页面容器、转场与左缘返回手势
 *  - 所有已打开的页面保持挂载, 非顶层用 visibility 隐藏, 返回时滚动位置不变
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  createNavigatorFactory,
  StackActions,
  StackRouter,
  useNavigationBuilder
} from '@react-navigation/native'
import { StyleSheet } from 'react-native-web'
import { holdKeyboard } from '../../runtime/keyboard'
import { Deferred } from '../../runtime/components/deferred'
import { SceneBoundary } from '../../runtime/scene-boundary'

const DURATION = 380
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)'

/** 左缘手势触发宽度 */
const EDGE_WIDTH = 28

/** 下层页面的视差位移比例与遮罩透明度 */
const PARALLAX = 0.3
const DIM = 0.12

/** iOS 从主屏幕打开时没有浏览器返回, 用自绘手势; 其余环境接入浏览器历史 */
const isIOSStandalone = () => window.navigator.standalone === true

/** 打开后自动聚焦输入框的页面 */
const AUTO_FOCUS_SCREENS = ['Search', 'RakuenSearch', 'TinygrailSearch']

/** 页面代码按需加载, 需要在派发路由动作时就弹出键盘 */
const KeyboardStackRouter = options => {
  const router = StackRouter(options)
  return {
    ...router,
    getStateForAction(state, action, config) {
      const { name, params } = action.payload || {}
      if (
        (action.type === 'PUSH' || action.type === 'NAVIGATE') &&
        AUTO_FOCUS_SCREENS.includes(name) &&
        params?._autoFocus !== false
      ) {
        holdKeyboard()
      }
      return router.getStateForAction(state, action, config)
    }
  }
}

const last = list => list[list.length - 1]

/** 某一进度下各层的样式, progress: 0 = 上层完全离场, 1 = 上层完全就位 */
const FRAMES = {
  slide_from_right: progress => ({
    upper: { transform: `translate3d(${(1 - progress) * 100}%,0,0)` },
    lower: { transform: `translate3d(${-progress * PARALLAX * 100}%,0,0)` },
    dim: progress * DIM
  }),
  slide_from_bottom: progress => ({
    upper: { transform: `translate3d(0,${(1 - progress) * 100}%,0)` },
    lower: { transform: 'none' },
    dim: progress * DIM
  }),
  fade: progress => ({
    upper: { opacity: String(progress) },
    lower: { opacity: '1' },
    dim: 0
  })
}
const getFrames = animation => FRAMES[animation] || FRAMES.slide_from_right

/** 让已按下的控件取消按压状态 */
function cancelTouch(event) {
  try {
    event.target.dispatchEvent(
      new TouchEvent('touchcancel', {
        bubbles: true,
        touches: [],
        targetTouches: [],
        changedTouches: Array.from(event.changedTouches)
      })
    )
  } catch (error) {}
}

/** 与浏览器历史联动: 栈每深入一层写入一条记录 */
function useBrowserHistory(depth, onBack) {
  const session = useRef({ id: Date.now(), depth: 0, ignore: 0 })
  const depthRef = useRef(depth)
  const backRef = useRef(onBack)
  backRef.current = onBack

  useEffect(() => {
    if (isIOSStandalone()) return undefined
    const current = session.current
    window.history.replaceState({ stack: current.id, depth: 0 }, '')

    const handlePopState = event => {
      if (current.ignore > 0) {
        current.ignore -= 1
        return
      }
      if (event.state?.stack !== current.id) return
      const target = event.state.depth
      if (target < depthRef.current) {
        current.depth = target
        backRef.current(depthRef.current - target, !!event.hasUAVisualTransition)
      } else if (target > depthRef.current) {
        current.ignore += 1
        window.history.go(depthRef.current - target)
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    depthRef.current = depth
    if (isIOSStandalone()) return
    const current = session.current
    while (current.depth < depth) {
      current.depth += 1
      window.history.pushState({ stack: current.id, depth: current.depth }, '')
    }
    if (current.depth > depth) {
      current.ignore += 1
      window.history.go(depth - current.depth)
      current.depth = depth
    }
  }, [depth])
}

function StackView({ state, navigation, descriptors }) {
  const { routes } = state
  const nodes = useRef(new Map())
  const containerRef = useRef(null)

  /** 已离开路由表但仍在播放离场动画的页面需要旧的描述 */
  const descriptorsRef = useRef({})
  descriptorsRef.current = { ...descriptorsRef.current, ...descriptors }

  /** 手势或浏览器已经完成了返回动画的页面 */
  const settledKey = useRef(null)

  const [snapshot, setSnapshot] = useState({ routes, transition: null })
  let { transition } = snapshot
  if (snapshot.routes !== routes) {
    const from = last(snapshot.routes)
    const to = last(routes)
    if (from.key !== to.key) {
      const isPush = !snapshot.routes.some(route => route.key === to.key)
      const { animation } = descriptorsRef.current[isPush ? to.key : from.key]?.options || {}
      const isSettled = !isPush && settledKey.current === from.key
      transition = {
        type: isPush ? 'push' : 'pop',
        from,
        to,
        animation: isSettled ? 'none' : animation
      }
    }
    setSnapshot({ routes, transition })
  }

  const isAnimating = !!transition
  const top = last(routes)

  const scenes = [...routes]
  if (transition && !routes.some(route => route.key === transition.from.key)) {
    if (transition.type === 'push') scenes.splice(scenes.length - 1, 0, transition.from)
    else scenes.push(transition.from)
  }

  const emit = useCallback(
    (type, key, closing) => navigation.emit({ type, target: key, data: { closing } }),
    [navigation]
  )

  // 转场
  useLayoutEffect(() => {
    if (!transition) return undefined

    const { type, from, to, animation } = transition
    const isPush = type === 'push'
    const upper = nodes.current.get(isPush ? to.key : from.key)
    const lower = nodes.current.get(isPush ? from.key : to.key)

    if (nodes.current.get(from.key)?.contains(document.activeElement)) {
      document.activeElement.blur()
    }
    emit('transitionStart', to.key, false)

    let animations = []
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      settledKey.current = null
      ;[upper, lower].forEach(resetNode)
      animations.forEach(item => item.cancel())
      setSnapshot(current =>
        current.transition === transition ? { ...current, transition: null } : current
      )
      if (!isPush) emit('transitionEnd', from.key, true)
      emit('transitionEnd', to.key, false)
    }

    if (animation === 'none' || !upper || !lower) {
      // 等本次提交完成再收尾
      const timer = setTimeout(finish, 0)
      return () => clearTimeout(timer)
    }

    const frames = getFrames(animation)
    const start = frames(isPush ? 0 : 1)
    const end = frames(isPush ? 1 : 0)
    const options = { duration: DURATION, easing: EASING, fill: 'both' }
    animations = [
      upper.animate([start.upper, end.upper], options),
      lower.animate([start.lower, end.lower], options),
      lower
        .querySelector(':scope > [data-dim]')
        .animate([{ opacity: start.dim }, { opacity: end.dim }], options)
    ]
    const timer = setTimeout(finish, DURATION + 20)
    return () => {
      clearTimeout(timer)
      if (!finished) animations.forEach(item => item.cancel())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transition])

  // 离场动画结束后清理已关闭页面的描述
  useEffect(() => {
    if (transition) return
    Object.keys(descriptorsRef.current).forEach(key => {
      if (!routes.some(route => route.key === key)) delete descriptorsRef.current[key]
    })
  }, [transition, routes])

  // 首个页面没有转场, 直接视为就位
  useEffect(() => {
    emit('transitionEnd', top.key, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const goBack = useCallback(
    (count = 1) => navigation.dispatch({ ...StackActions.pop(count), target: state.key }),
    [navigation, state.key]
  )

  useBrowserHistory(routes.length - 1, (count, hasVisualTransition) => {
    if (hasVisualTransition) settledKey.current = top.key
    goBack(count)
  })

  // 左缘返回手势
  const gestureContext = useRef(null)
  gestureContext.current = {
    enabled:
      routes.length > 1 && !isAnimating && descriptors[top.key]?.options.gestureEnabled !== false,
    top: top.key,
    previous: routes[routes.length - 2]?.key,
    animation: descriptors[top.key]?.options.animation,
    goBack
  }
  useEffect(() => {
    const container = containerRef.current
    if (!container || !isIOSStandalone()) return undefined

    let gesture = null

    const handleStart = event => {
      const { enabled, top: upperKey, previous, animation } = gestureContext.current
      const touch = event.touches[0]
      // 按下的元素被移除后收不到抬手事件, 新的单指触摸开始时丢弃上一次未完成的手势
      if (gesture && !gesture.active && event.touches.length === 1) gesture = null
      if (!enabled || gesture || event.touches.length > 1 || touch.clientX > EDGE_WIDTH) return
      gesture = {
        active: false,
        x: touch.clientX,
        y: touch.clientY,
        width: container.clientWidth,
        progress: 1,
        samples: [],
        upperKey,
        upper: nodes.current.get(upperKey),
        lower: nodes.current.get(previous),
        frames: getFrames(animation === 'none' ? undefined : animation)
      }
    }

    const handleMove = event => {
      if (!gesture || gesture.settling) return
      const touch = event.touches[0]
      const dx = touch.clientX - gesture.x
      if (!gesture.active) {
        if (dx <= 0 || Math.abs(touch.clientY - gesture.y) > dx) {
          gesture = null
          return
        }
        gesture.active = true
        cancelTouch(event)
        gesture.lower.style.visibility = 'visible'
        document.activeElement?.blur?.()
      }
      event.preventDefault()
      event.stopPropagation()
      gesture.progress = 1 - Math.min(1, Math.max(0, dx / gesture.width))
      gesture.samples = [...gesture.samples.slice(-4), { x: touch.clientX, time: event.timeStamp }]
      applyFrame(gesture)
    }

    const handleEnd = event => {
      // 忽略 cancelTouch 派发的合成事件
      if (!gesture || gesture.settling || !event.isTrusted) return
      const current = gesture
      if (!current.active) {
        gesture = null
        return
      }
      event.stopPropagation()
      current.settling = true

      const [first] = current.samples
      const latest = last(current.samples)
      const velocity = (latest.x - first.x) / Math.max(1, latest.time - first.time)
      const shouldClose =
        event.type !== 'touchcancel' &&
        (velocity > 0.35 || (current.progress < 0.6 && velocity > -0.2))

      settle(current, shouldClose ? 0 : 1, () => {
        gesture = null
        if (!shouldClose) {
          resetNode(current.upper)
          resetNode(current.lower)
          current.lower.style.visibility = 'hidden'
          return
        }
        settledKey.current = current.upperKey
        gestureContext.current.goBack()
        // 返回被 beforeRemove 拦截时页面仍在, 复位
        setTimeout(() => {
          if (gestureContext.current.top !== current.upperKey) return
          settledKey.current = null
          resetNode(current.upper)
          resetNode(current.lower)
          current.lower.style.visibility = 'hidden'
        }, 120)
      })
    }

    const stopWhileActive = event => {
      if (gesture?.active) event.stopPropagation()
    }

    const moveOptions = { capture: true, passive: false }
    container.addEventListener('touchstart', handleStart, { capture: true, passive: true })
    container.addEventListener('touchmove', handleMove, moveOptions)
    container.addEventListener('touchend', handleEnd, true)
    container.addEventListener('touchcancel', handleEnd, true)
    container.addEventListener('pointermove', stopWhileActive, true)
    return () => {
      container.removeEventListener('touchstart', handleStart, true)
      container.removeEventListener('touchmove', handleMove, moveOptions)
      container.removeEventListener('touchend', handleEnd, true)
      container.removeEventListener('touchcancel', handleEnd, true)
      container.removeEventListener('pointermove', stopWhileActive, true)
    }
  }, [])

  return (
    <div ref={containerRef} style={styles.container}>
      {scenes.map(route => {
        const descriptor = descriptors[route.key] || descriptorsRef.current[route.key]
        if (!descriptor) return null
        const isVisible =
          route.key === top.key ||
          (isAnimating && (route.key === transition.from.key || route.key === transition.to.key))
        return (
          <div
            key={route.key}
            ref={node => {
              if (node) nodes.current.set(route.key, node)
              else nodes.current.delete(route.key)
            }}
            data-scene={route.name}
            style={{
              ...styles.scene,
              ...StyleSheet.flatten(descriptor.options.contentStyle),
              visibility: isVisible ? 'visible' : 'hidden',
              pointerEvents: isVisible && !isAnimating ? 'auto' : 'none'
            }}
          >
            <Deferred>
              <SceneBoundary onBack={routes.length > 1 ? () => goBack() : undefined}>
                {descriptor.render()}
              </SceneBoundary>
            </Deferred>
            <div data-dim='' style={styles.dim} />
          </div>
        )
      })}
    </div>
  )
}

function applyFrame({ upper, lower, frames, progress }) {
  const frame = frames(progress)
  Object.assign(upper.style, frame.upper)
  Object.assign(lower.style, frame.lower)
  lower.querySelector(':scope > [data-dim]').style.opacity = String(frame.dim)
}

function resetNode(node) {
  if (!node) return
  node.style.transform = ''
  node.style.opacity = ''
  const dim = node.querySelector(':scope > [data-dim]')
  if (dim) dim.style.opacity = '0'
}

/** 松手后滑到目标进度 */
function settle(gesture, target, callback) {
  const { upper, lower, frames, progress } = gesture
  const start = frames(progress)
  const end = frames(target)
  const duration = Math.max(120, DURATION * Math.abs(progress - target))
  const options = { duration, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'both' }
  const animations = [
    upper.animate([start.upper, end.upper], options),
    lower.animate([start.lower, end.lower], options)
  ]
  setTimeout(() => {
    applyFrame({ ...gesture, progress: target })
    animations.forEach(item => item.cancel())
    callback()
  }, duration)
}

function NativeStackNavigator({
  id,
  initialRouteName,
  children,
  screenListeners,
  screenOptions,
  ...rest
}) {
  const { state, descriptors, navigation, NavigationContent } = useNavigationBuilder(
    KeyboardStackRouter,
    {
      id,
      initialRouteName,
      children,
      screenListeners,
      screenOptions
    }
  )

  return (
    <NavigationContent>
      <StackView {...rest} state={state} navigation={navigation} descriptors={descriptors} />
    </NavigationContent>
  )
}

export const createNativeStackNavigator = createNavigatorFactory(NativeStackNavigator)

const styles = {
  container: {
    position: 'absolute',
    inset: 0,
    overflow: 'hidden'
  },
  scene: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    isolation: 'isolate'
  },
  dim: {
    position: 'absolute',
    inset: 0,
    zIndex: 2147483000,
    opacity: 0,
    backgroundColor: '#000',
    pointerEvents: 'none'
  }
}
