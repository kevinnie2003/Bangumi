/** 弹层: 底部面板、菜单、提示 */
import { signal } from '@preact/signals'
import type { ComponentChildren, VNode } from 'preact'
import { flushSync } from 'preact/compat'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon, type IconName } from './icon'

type Render = (close: () => void) => VNode

const overlays = signal<{ key: number; render: Render }[]>([])

let nextKey = 1

/** 打开弹层, 同步渲染以便在手势内聚焦输入框 */
export function openOverlay(render: Render) {
  const key = nextKey++
  const close = () => {
    overlays.value = overlays.value.filter(item => item.key !== key)
  }
  flushSync(() => {
    overlays.value = [...overlays.value, { key, render: () => render(close) }]
  })
  return close
}

export const Overlays = () => (
  <>
    {overlays.value.map(({ key, render }) => (
      <OverlayItem key={key} render={render} />
    ))}
  </>
)

const OverlayItem = ({ render }: { render: Render }) => render(() => {})

const CLOSE_DURATION = 220

interface SheetProps {
  title?: ComponentChildren
  children: ComponentChildren | ((close: () => void) => ComponentChildren)
  class?: string
  onClose: () => void
}

/** 底部面板, 点按遮罩或下拉标题栏关闭 */
export function Sheet({ title, children, class: className = '', onClose }: SheetProps) {
  const [isClosing, setIsClosing] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const start = useRef(0)
  const offset = useRef(0)

  const close = () => {
    if (isClosing) return
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    setIsClosing(true)
    setTimeout(onClose, CLOSE_DURATION)
  }

  const handleMove = (event: TouchEvent) => {
    offset.current = Math.max(0, event.touches[0].clientY - start.current)
    panel.current!.style.translate = `0 ${offset.current}px`
  }
  const handleEnd = () => {
    if (offset.current > 80) close()
    else panel.current!.style.translate = ''
    offset.current = 0
  }

  return (
    <div class='overlay' data-closing={isClosing}>
      <div class='overlay-mask' onClick={close} />
      <div ref={panel} class={`sheet ${className}`} role='dialog'>
        <div
          class='sheet-head'
          onTouchStart={event => (start.current = event.touches[0].clientY)}
          onTouchMove={handleMove}
          onTouchEnd={handleEnd}
          onTouchCancel={handleEnd}
        >
          <span class='sheet-grabber' />
          {title && <div class='sheet-title'>{title}</div>}
        </div>
        {typeof children === 'function' ? children(close) : children}
      </div>
    </div>
  )
}

export interface MenuItem {
  label: ComponentChildren
  icon?: IconName
  isActive?: boolean
  isDanger?: boolean
  onSelect: () => void
}

export function showMenu(items: (MenuItem | false | undefined)[], title?: ComponentChildren) {
  openOverlay(onClose => (
    <Sheet title={title} onClose={onClose} class='menu'>
      {close => (
        <div class='menu-items'>
          {items.map(
            (item, index) =>
              item && (
                <button
                  key={index}
                  class='menu-item'
                  data-active={item.isActive}
                  data-danger={item.isDanger}
                  onClick={() => {
                    close()
                    item.onSelect()
                  }}
                >
                  {item.icon && <Icon name={item.icon} size={20} />}
                  <span class='grow'>{item.label}</span>
                  {item.isActive && <Icon name='check' size={20} />}
                </button>
              )
          )}
        </div>
      )}
    </Sheet>
  ))
}

export const confirm = (message: string, action: string) =>
  new Promise<boolean>(resolve => {
    let isConfirmed = false
    openOverlay(onClose => (
      <Sheet
        title={message}
        class='menu'
        onClose={() => {
          onClose()
          resolve(isConfirmed)
        }}
      >
        {close => (
          <div class='menu-items'>
            <button
              class='menu-item'
              data-danger
              onClick={() => {
                isConfirmed = true
                close()
              }}
            >
              <span class='grow center'>{action}</span>
            </button>
            <button class='menu-item' onClick={close}>
              <span class='grow center'>取消</span>
            </button>
          </div>
        )}
      </Sheet>
    ))
  })

const message = signal<{ text: string; key: number } | null>(null)

export function toast(text: string) {
  message.value = { text, key: Date.now() }
}

export const toastError = (error: unknown) =>
  toast(error instanceof Error ? error.message : String(error))

export function Toast() {
  const { value } = message
  useEffect(() => {
    if (!value) return
    // 清理在绘制后才执行, 到时可能已经换成新的提示
    const timer = setTimeout(() => {
      if (message.peek() === value) message.value = null
    }, 2400)
    return () => clearTimeout(timer)
  }, [value])
  return (
    value && (
      <div key={value.key} class='toast' role='status'>
        {value.text}
      </div>
    )
  )
}
