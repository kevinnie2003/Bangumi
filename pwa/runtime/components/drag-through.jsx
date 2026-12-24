/**
 * 覆盖在列表上方的头图:
 *  - 从空白处开始的手势由 CSS 交给下层列表 (样式见 public/index.html)
 *  - 从头像、昵称等按钮上开始的上下拖动, 由脚本带动下层列表滚动
 */
import { useEffect, useRef } from 'react'

/** 超过此位移视为拖动 */
const SLOP = 6

/** 惯性每毫秒的衰减, 同 UIScrollView 的 normal */
const DECELERATION = 0.998

const isList = node =>
  /auto|scroll/.test(window.getComputedStyle(node).overflowY) &&
  node.scrollHeight > node.clientHeight

/** 手指下方的纵向滚动容器 */
function findList(x, y) {
  for (const element of document.elementsFromPoint(x, y)) {
    for (let node = element; node; node = node.parentElement) {
      if (isList(node)) return node
    }
  }
  return null
}

export function DragThrough({ disabled = false, children }) {
  const ref = useRef(null)

  useEffect(() => {
    const node = ref.current
    let drag = null
    let frame = 0

    const stop = () => cancelAnimationFrame(frame)

    const handleStart = event => {
      drag = null
      if (event.touches.length > 1 || !node.firstElementChild.contains(event.target)) return
      const { clientX: x, clientY: y } = event.touches[0]
      const list = findList(x, y)
      if (list) drag = { x, y, list, top: list.scrollTop, active: false, samples: [] }
    }

    const handleMove = event => {
      if (!drag) return
      const { clientX, clientY } = event.touches[0]
      const dx = clientX - drag.x
      const dy = clientY - drag.y
      if (!drag.active) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return
        if (Math.abs(dx) > Math.abs(dy)) {
          drag = null
          return
        }
        drag.active = true
      }
      if (event.cancelable) event.preventDefault()
      drag.list.scrollTop = drag.top - dy
      drag.samples = [...drag.samples.slice(-4), { y: clientY, time: event.timeStamp }]
    }

    const handleEnd = () => {
      const current = drag
      drag = null
      if (!current?.active || current.samples.length < 2) return
      const { list, samples } = current
      const first = samples[0]
      const latest = samples[samples.length - 1]
      let velocity = (first.y - latest.y) / Math.max(1, latest.time - first.time)
      let top = list.scrollTop
      let last = performance.now()
      const step = now => {
        const elapsed = now - last
        last = now
        top += velocity * elapsed
        velocity *= DECELERATION ** elapsed
        list.scrollTop = top
        const isAtEdge = Math.abs(list.scrollTop - top) > 1
        if (!isAtEdge && Math.abs(velocity) > 0.02) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }

    // 惯性滚动期间触摸任意位置都立即停止
    window.addEventListener('touchstart', stop, { capture: true, passive: true })
    node.addEventListener('touchstart', handleStart, { passive: true })
    node.addEventListener('touchmove', handleMove, { passive: false })
    node.addEventListener('touchend', handleEnd)
    node.addEventListener('touchcancel', handleEnd)
    return () => {
      stop()
      window.removeEventListener('touchstart', stop, true)
      node.removeEventListener('touchstart', handleStart)
      node.removeEventListener('touchmove', handleMove)
      node.removeEventListener('touchend', handleEnd)
      node.removeEventListener('touchcancel', handleEnd)
    }
  }, [])

  return (
    <div ref={ref} data-drag-through={disabled ? 'none' : ''} style={{ display: 'contents' }}>
      {children}
    </div>
  )
}
