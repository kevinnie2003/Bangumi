/** 可左右滑动切换的标签页, 滑动由浏览器原生滚动完成 */
import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { ActiveContext } from './scroll'

interface Props {
  tabs: string[]
  /** 标签左侧的附加按钮 */
  before?: ComponentChildren
  children: (index: number) => ComponentChildren
  initial?: number
  onChange?: (index: number) => void
}

export function Pager({ tabs, before, children, initial = 0, onChange }: Props) {
  const [index, setIndex] = useState(initial)
  const [mounted, setMounted] = useState(() => new Set([initial]))
  const scroller = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const indicator = useRef<HTMLSpanElement>(null)

  const mount = (...items: number[]) => {
    const added = items.filter(item => item >= 0 && item < tabs.length && !mounted.has(item))
    if (added.length) setMounted(current => new Set([...current, ...added]))
  }

  /** 指示条跟随滑动位置 */
  const follow = () => {
    const { scrollLeft, offsetWidth } = scroller.current!
    if (!offsetWidth) return
    const position = Math.min(tabs.length - 1, Math.max(0, scrollLeft / offsetWidth))
    const items = bar.current!.querySelectorAll<HTMLElement>('.tab-label')
    const left = Math.floor(position)
    const from = items[left]
    const to = items[Math.min(left + 1, tabs.length - 1)]
    const centerOf = (item: HTMLElement) => item.offsetLeft + item.offsetWidth / 2
    const center = centerOf(from) + (centerOf(to) - centerOf(from)) * (position - left)
    indicator.current!.style.transform = `translate3d(${center - 8}px, 0, 0)`
    return position
  }

  useLayoutEffect(() => {
    scroller.current!.scrollLeft = index * scroller.current!.offsetWidth
    follow()
  }, [tabs.length])

  useEffect(() => {
    const observer = new ResizeObserver(follow)
    observer.observe(bar.current!)
    return () => observer.disconnect()
  }, [])

  const handleScroll = () => {
    const position = follow()
    if (position === undefined) return
    mount(Math.floor(position + 0.02), Math.ceil(position - 0.02))
    const next = Math.round(position)
    if (next !== index) {
      setIndex(next)
      onChange?.(next)
      bar
        .current!.querySelectorAll('.tab-label')
        [next].scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }

  const select = (next: number) => {
    mount(next)
    const { offsetWidth } = scroller.current!
    scroller.current!.scrollTo({
      left: next * offsetWidth,
      behavior: Math.abs(next - index) === 1 ? 'smooth' : 'instant'
    })
  }

  return (
    <div class='pager'>
      <div class='tab-bar'>
        {before}
        <div ref={bar} class='tab-labels'>
          {tabs.map((label, item) => (
            <button
              key={label}
              class='tab-label'
              data-active={item === index}
              onClick={() => (item === index ? undefined : select(item))}
            >
              {label}
            </button>
          ))}
          <span ref={indicator} class='tab-indicator' />
        </div>
      </div>
      <div ref={scroller} class='pages' onScroll={handleScroll}>
        {tabs.map((label, item) => (
          <section key={label} class='page'>
            {mounted.has(item) && (
              <ActiveContext.Provider value={item === index}>
                {children(item)}
              </ActiveContext.Provider>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
