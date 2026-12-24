/** 纵向滚动区域: 下拉刷新、触底加载 */
import type { ComponentChildren, Ref } from 'preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { createContext } from 'preact'
import { onReselect, type TabKey } from '../lib/router'

const PULL_DISTANCE = 64

/** 所在的标签页, 再次点按标签时回到顶部 */
export const TabContext = createContext<TabKey | null>(null)

/** 是否为当前显示的内容 */
export const ActiveContext = createContext(true)

interface Props {
  children: ComponentChildren
  class?: string
  onRefresh?: () => Promise<unknown>
  onEnd?: () => void
  onScroll?: (top: number) => void
  scrollRef?: Ref<HTMLDivElement> & { current: HTMLDivElement | null }
}

export function Scroll({ children, class: className = '', onRefresh, onEnd, onScroll, scrollRef }: Props) {
  const own = useRef<HTMLDivElement>(null)
  const ref = scrollRef || own
  const spinner = useRef<HTMLDivElement>(null)
  const sentinel = useRef<HTMLDivElement>(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const tab = useContext(TabContext)
  const isActive = useContext(ActiveContext)
  const handlers = useRef({ onRefresh, onEnd, isRefreshing })
  handlers.current = { onRefresh, onEnd, isRefreshing }

  const refresh = async () => {
    const { onRefresh, isRefreshing } = handlers.current
    if (!onRefresh || isRefreshing) return
    setIsRefreshing(true)
    const minimum = new Promise(resolve => setTimeout(resolve, 400))
    await Promise.all([onRefresh().catch(() => {}), minimum])
    setIsRefreshing(false)
  }

  useEffect(() => {
    if (!tab || !isActive) return
    return onReselect(key => {
      if (key !== tab) return
      const scroller = ref.current!
      if (scroller.scrollTop > 4) scroller.scrollTo({ top: 0, behavior: 'smooth' })
      else refresh()
    })
  }, [tab, isActive])

  useEffect(() => {
    if (!onRefresh) return
    const scroller = ref.current!
    let start: { x: number; y: number } | null = null
    let distance = 0

    const show = (value: number, isAnimated: boolean) => {
      distance = value
      const { style } = spinner.current!
      style.transition = isAnimated ? '' : 'none'
      style.setProperty('--pull', String(Math.min(1, value / PULL_DISTANCE)))
    }
    const handleStart = (event: TouchEvent) => {
      const { clientX: x, clientY: y } = event.touches[0]
      start = scroller.scrollTop <= 0 && event.touches.length === 1 ? { x, y } : null
    }
    const handleMove = (event: TouchEvent) => {
      if (!start) return
      const { clientX, clientY } = event.touches[0]
      const x = clientX - start.x
      const y = clientY - start.y
      if (!distance && (y < 0 || Math.abs(x) > Math.abs(y))) {
        if (Math.abs(x) > 8 || y < -8) start = null
        return
      }
      if (scroller.scrollTop <= 0) show(Math.max(0, y * 0.45), false)
    }
    const handleEnd = () => {
      if (start && distance >= PULL_DISTANCE) refresh()
      start = null
      if (distance) show(0, true)
    }
    const passive = { passive: true }
    scroller.addEventListener('touchstart', handleStart, passive)
    scroller.addEventListener('touchmove', handleMove, passive)
    scroller.addEventListener('touchend', handleEnd, passive)
    scroller.addEventListener('touchcancel', handleEnd, passive)
    return () => {
      scroller.removeEventListener('touchstart', handleStart)
      scroller.removeEventListener('touchmove', handleMove)
      scroller.removeEventListener('touchend', handleEnd)
      scroller.removeEventListener('touchcancel', handleEnd)
    }
  }, [!!onRefresh])

  useEffect(() => {
    if (!onEnd) return
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && handlers.current.onEnd?.(),
      { root: ref.current, rootMargin: '0px 0px 1000px 0px' }
    )
    observer.observe(sentinel.current!)
    return () => observer.disconnect()
  })

  return (
    <div class='scroll-frame'>
      <div
        ref={ref}
        class={`scroll ${className}`}
        onScroll={onScroll && (event => onScroll(event.currentTarget.scrollTop))}
      >
        <div class='scroll-content'>
          {children}
          {onEnd && <div ref={sentinel} class='sentinel' />}
        </div>
      </div>
      {onRefresh && (
        <div ref={spinner} class='pull' data-refreshing={isRefreshing}>
          <span class='spinner' />
        </div>
      )}
    </div>
  )
}
