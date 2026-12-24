/** 页面栈: 转场动画与左边缘返回手势, 下层页面保持挂载 */
import { createContext, type ComponentChildren, type FunctionComponent } from 'preact'
import { memo } from 'preact/compat'
import { useContext, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { navigator, stack, type Route } from '../lib/router'
import { ErrorBoundary } from './error-boundary'

const DURATION = 380
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)'

/** 下层页面在转场中的位移比例 */
const PARALLAX = 0.3

const ROOT_KEY = 0

const scenes = new Map<number, HTMLElement>()

/** 转场进度: 0 为上层页面完全展开, 1 为完全移出 */
interface Transition {
  top: HTMLElement
  animations: Animation[]
}

let transition: Transition | null = null

const transforms = (progress: number) => ({
  top: `translate3d(${progress * 100}%, 0, 0)`,
  under: `translate3d(${(progress - 1) * PARALLAX * 100}%, 0, 0)`
})

const dimOf = (scene: HTMLElement) => scene.lastElementChild as HTMLElement

function place(top: HTMLElement, under: HTMLElement, progress: number) {
  const { top: topTransform, under: underTransform } = transforms(progress)
  top.style.transform = topTransform
  under.style.transform = underTransform
  dimOf(under).style.opacity = String(1 - progress)
}

function progressOf(scene: HTMLElement) {
  const { transform } = getComputedStyle(scene)
  return transform === 'none' ? 0 : new DOMMatrix(transform).m41 / scene.offsetWidth
}

/** 停在当前位置 */
function interrupt() {
  if (!transition) return null
  const { top, animations } = transition
  const progress = progressOf(top)
  animations.forEach(animation => {
    animation.onfinish = null
    animation.cancel()
  })
  transition = null
  return progress
}

function run(top: HTMLElement, under: HTMLElement, from: number, to: number, onEnd: () => void) {
  interrupt()
  const start = transforms(from)
  const end = transforms(to)
  const options: KeyframeAnimationOptions = {
    duration: Math.max(180, DURATION * Math.abs(to - from)),
    easing: EASING,
    fill: 'both'
  }
  under.removeAttribute('data-covered')
  const animations = [
    top.animate({ transform: [start.top, end.top] }, options),
    under.animate({ transform: [start.under, end.under] }, options),
    dimOf(under).animate({ opacity: [1 - from, 1 - to] }, options)
  ]
  const current = { top, animations }
  transition = current
  animations[0].onfinish = () => {
    if (transition !== current) return
    transition = null
    onEnd()
    animations.forEach(animation => animation.cancel())
  }
}

/** 只显示最上层页面 */
function settle() {
  const { value: routes } = stack
  const topKey = routes[routes.length - 1]?.key ?? ROOT_KEY
  scenes.forEach((scene, key) => {
    scene.style.transform = ''
    dimOf(scene).style.opacity = ''
    scene.toggleAttribute('data-covered', key !== topKey)
  })
}

function topPair() {
  const { value: routes } = stack
  const top = routes[routes.length - 1]
  if (!top) return null
  const under = routes[routes.length - 2]?.key ?? ROOT_KEY
  return { key: top.key, top: scenes.get(top.key)!, under: scenes.get(under)! }
}

const blur = () => (document.activeElement as HTMLElement | null)?.blur?.()

function dismiss(from: number) {
  const pair = topPair()
  if (!pair?.top || !pair.under) return
  const { key, top, under } = pair
  top.style.pointerEvents = 'none'
  run(top, under, from, 1, () => {
    stack.value = stack.value.filter(route => route.key !== key)
    settle()
  })
}

let popping = 0

navigator.pop = () => {
  const pair = topPair()
  if (!pair) return
  blur()
  // 上一次返回的动画未结束时直接完成, 再返回下一层
  if (transition && popping === pair.key) {
    interrupt()
    stack.value = stack.value.filter(route => route.key !== pair.key)
    settle()
    navigator.pop()
    return
  }
  popping = pair.key
  dismiss(interrupt() ?? 0)
}

/** 左边缘拖动返回 */
function Edge() {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const edge = ref.current!
    let pair: ReturnType<typeof topPair> = null
    let startX = 0
    let progress = 0
    let samples: [time: number, x: number][] = []

    const handleStart = (event: TouchEvent) => {
      if (event.touches.length > 1 || transition) return
      pair = topPair()
      if (!pair) return
      startX = event.touches[0].clientX
      progress = 0
      samples = [[event.timeStamp, startX]]
      pair.under.removeAttribute('data-covered')
      blur()
    }
    const handleMove = (event: TouchEvent) => {
      if (!pair) return
      event.preventDefault()
      const { clientX } = event.touches[0]
      samples = [...samples.slice(-4), [event.timeStamp, clientX]]
      progress = Math.min(1, Math.max(0, (clientX - startX) / pair.top.offsetWidth))
      place(pair.top, pair.under, progress)
    }
    const handleEnd = () => {
      if (!pair) return
      const [firstTime, firstX] = samples[0]
      const [lastTime, lastX] = samples[samples.length - 1]
      const speed = (lastX - firstX) / Math.max(1, lastTime - firstTime)
      const { top, under } = pair
      pair = null
      if (speed > 0.3 || (progress > 0.4 && speed > -0.3)) dismiss(progress)
      else run(top, under, progress, 0, settle)
    }

    edge.addEventListener('touchstart', handleStart, { passive: true })
    edge.addEventListener('touchmove', handleMove, { passive: false })
    edge.addEventListener('touchend', handleEnd)
    edge.addEventListener('touchcancel', handleEnd)
    return () => {
      edge.removeEventListener('touchstart', handleStart)
      edge.removeEventListener('touchmove', handleMove)
      edge.removeEventListener('touchend', handleEnd)
      edge.removeEventListener('touchcancel', handleEnd)
    }
  }, [])

  return <div ref={ref} class='edge' />
}

const ReadyContext = createContext(true)

/** 转场动画是否已结束, 用于延后渲染首屏以外的内容 */
export const useReady = () => useContext(ReadyContext)

interface SceneProps {
  sceneKey: number
  isAnimated: boolean
  children: ComponentChildren
}

function Scene({ sceneKey, isAnimated, children }: SceneProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [isReady, setIsReady] = useState(!isAnimated)

  useLayoutEffect(() => {
    scenes.set(sceneKey, ref.current!)
    if (isAnimated) {
      blur()
      interrupt()
      const pair = topPair()
      if (pair?.key === sceneKey && pair.under) {
        run(pair.top, pair.under, 1, 0, settle)
      }
      const timer = setTimeout(() => setIsReady(true), DURATION)
      return () => {
        clearTimeout(timer)
        scenes.delete(sceneKey)
      }
    }
    settle()
    return () => {
      scenes.delete(sceneKey)
    }
  }, [])

  return (
    <div ref={ref} class='scene'>
      <ReadyContext.Provider value={isReady}>
        <ErrorBoundary canGoBack={sceneKey !== ROOT_KEY}>{children}</ErrorBoundary>
      </ReadyContext.Provider>
      <div class='scene-dim' />
    </div>
  )
}

type Screens = Record<string, FunctionComponent<any>>

const RouteScene = memo(
  ({ route, screens, isAnimated }: { route: Route; screens: Screens; isAnimated: boolean }) => {
    const Screen = screens[route.name]
    return (
      <Scene sceneKey={route.key} isAnimated={isAnimated}>
        <Screen {...route.params} />
      </Scene>
    )
  },
  (previous, next) => previous.route === next.route
)

export function Stack({ screens, children }: { screens: Screens; children: ComponentChildren }) {
  const routes = stack.value
  const isMounted = useRef(false)

  useLayoutEffect(() => {
    isMounted.current = true
  }, [])
  // 直接回到首页时没有动画
  useLayoutEffect(() => {
    if (!transition) settle()
  }, [routes])

  return (
    <div class='stack'>
      <Scene sceneKey={ROOT_KEY} isAnimated={false}>
        {children}
      </Scene>
      {routes.map(route => (
        <RouteScene key={route.key} route={route} screens={screens} isAnimated={isMounted.current} />
      ))}
      {routes.length > 0 && <Edge />}
    </div>
  )
}
