/** 通用界面 */
import type { ComponentChildren, VNode } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { compact, titleOf } from '../lib/format'
import { pop } from '../lib/router'
import { HttpError } from '../lib/http'
import { isDark, setSetting, settings } from '../lib/settings'
import type { Reaction } from '../lib/types'
import { reactionUrl } from '../lib/emoji'
import { Icon, type IconName } from './icon'
import { Logo } from './logo'

export const IconButton = ({
  name,
  label,
  size = 24,
  badge,
  onClick
}: {
  name: IconName
  label: string
  size?: number
  badge?: number
  onClick: () => void
}) => (
  <button class='icon-button' aria-label={label} onClick={onClick}>
    <Icon name={name} size={size} />
    {!!badge && <span class='badge'>{badge > 99 ? '99+' : badge}</span>}
  </button>
)

interface HeaderProps {
  title?: ComponentChildren
  left?: ComponentChildren
  right?: ComponentChildren
  class?: string
}

export const Header = ({ title, left, right, class: className = '' }: HeaderProps) => (
  <header class={`header ${className}`}>
    <div class='header-side'>{left ?? <IconButton name='back' label='返回' onClick={pop} />}</div>
    <h1 class='header-title'>{title}</h1>
    <div class='header-side header-right'>{right}</div>
  </header>
)

const toggleTheme = () => setSetting('theme', isDark.value ? 'light' : 'dark')

export const LogoHeader = (props: Omit<HeaderProps, 'title'>) => (
  <Header
    {...props}
    title={
      settings.value.isLogoToggle ? (
        <button aria-label='切换主题' onClick={toggleTheme}>
          <Logo />
        </button>
      ) : (
        <Logo />
      )
    }
  />
)

export const Loading = () => (
  <div class='state'>
    <span class='spinner' />
  </div>
)

export const Empty = ({ children = '好像什么都没有' }: { children?: ComponentChildren }) => (
  <div class='state'>
    <img
      src='https://bgm.tv/img/smiles/musume/musume_01.gif'
      alt=''
      width='64'
      height='64'
      loading='lazy'
    />
    <p>{children}</p>
  </div>
)

export const Failure = ({ error, onRetry }: { error: Error; onRetry: () => void }) => (
  <div class='state'>
    <p>{error.message}</p>
    {error instanceof HttpError && <p class='sub small'>{error.path}</p>}
    <button class='button' onClick={onRetry}>
      重试
    </button>
  </div>
)

interface StatusProps {
  isLoading: boolean
  error?: Error
  data?: unknown
  refresh: () => unknown
}

/** 尚无数据时的加载与错误提示 */
export function Status({ isLoading, error, data, refresh }: StatusProps) {
  if (data !== undefined) return null
  if (error && !isLoading) return <Failure error={error} onRetry={refresh} />
  return <Loading />
}

interface ListProps<T> {
  items: T[]
  children: (item: T, index: number) => VNode | null | false
  /** 至少渲染的数量 */
  initial?: number
  step?: number
  hasMore?: boolean
  onEnd?: () => void
}

/** 长列表: 随滚动分批渲染, 到底后加载下一页 */
export function List<T>({
  items,
  children,
  initial = 12,
  step = 20,
  hasMore,
  onEnd
}: ListProps<T>) {
  const [loaded, setCount] = useState(initial)
  const count = Math.max(loaded, initial)
  const sentinel = useRef<HTMLDivElement>(null)
  const isPending = count < items.length || hasMore

  useEffect(() => {
    if (!isPending) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        if (count < items.length) setCount(count + step)
        else onEnd?.()
      },
      { root: sentinel.current!.closest('.scroll'), rootMargin: '0px 0px 1200px 0px' }
    )
    observer.observe(sentinel.current!)
    return () => observer.disconnect()
  }, [count, items.length, isPending, onEnd])

  return (
    <>
      {items.slice(0, count).map(children)}
      {isPending && (
        <div ref={sentinel} class='state state-more'>
          <span class='spinner' />
        </div>
      )}
    </>
  )
}

/** 滚动到附近后为 true */
export function useNear(distance = 400) {
  const ref = useRef<HTMLDivElement>(null)
  const [isNear, setIsNear] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setIsNear(true)
        observer.disconnect()
      },
      { root: ref.current.closest('.scroll'), rootMargin: `${distance}px 0px` }
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return { ref, isNear }
}

/** 逐帧渲染各个部分, 分散长页面的渲染耗时 */
export function Progressive({
  children,
  initial = 2
}: {
  children: ComponentChildren[]
  initial?: number
}) {
  const [count, setCount] = useState(initial)
  useEffect(() => {
    if (count >= children.length) return
    const frame = requestAnimationFrame(() => setCount(count + 1))
    return () => cancelAnimationFrame(frame)
  }, [count, children.length])
  return <>{children.slice(0, count)}</>
}

export const Stars = ({ score }: { score: number }) => (
  <span class='stars' aria-hidden='true'>
    {[1, 2, 3, 4, 5].map(index => (
      <Icon
        key={index}
        size={13}
        name={
          score >= index * 2 - 0.3
            ? 'star'
            : score >= index * 2 - 1.3
            ? 'star-half'
            : 'star-outline'
        }
      />
    ))}
  </span>
)

/** 排名、星级与评分 */
export function Score({ score, rank, total }: { score: number; rank?: number; total?: number }) {
  if (settings.value.isScoreHidden) return null
  return (
    <span class='score'>
      {!!rank && <span class='rank'>{rank}</span>}
      {score > 0 && (
        <>
          <Stars score={score} />
          <strong>{score.toFixed(1)}</strong>
        </>
      )}
      {!!total && <span class='sub'>({compact(total)})</span>}
    </span>
  )
}

export const Section = ({
  title,
  extra,
  children,
  onMore
}: {
  title: ComponentChildren
  extra?: ComponentChildren
  children: ComponentChildren
  onMore?: () => void
}) => (
  <section class='section'>
    <div class='section-head' onClick={onMore}>
      <h2>{title}</h2>
      {extra}
      {onMore && <Icon name='right' size={20} class='sub' />}
    </div>
    {children}
  </section>
)

/** 中文名, 与不同的原名 */
export function Title({
  item,
  class: className = ''
}: {
  item: { name: string; nameCN: string }
  class?: string
}) {
  const title = titleOf(item)
  const original = titleOf({ name: item.name })
  return (
    <span class={`title ${className}`}>
      {title}
      {original && original !== title && <small> {original}</small>}
    </span>
  )
}

/** 过长的内容先收起 */
export function Collapsible({
  children,
  height = 120
}: {
  children: ComponentChildren
  height?: number
}) {
  const content = useRef<HTMLDivElement>(null)
  const [isOverflow, setIsOverflow] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setIsOverflow(entry.contentRect.height > height + 24)
    )
    observer.observe(content.current!)
    return () => observer.disconnect()
  }, [height])

  const isCollapsed = isOverflow && !isOpen
  return (
    <div class='collapsible' data-collapsed={isCollapsed}>
      <div style={isOpen ? undefined : { maxHeight: height + 24, overflow: 'hidden' }}>
        <div ref={content}>{children}</div>
      </div>
      {isOverflow && (
        <button
          class='collapsible-toggle'
          aria-label={isOpen ? '收起' : '展开'}
          onClick={() => setIsOpen(!isOpen)}
        >
          <Icon name={isOpen ? 'up' : 'down'} size={20} />
        </button>
      )}
    </div>
  )
}

/** 已有的贴贴 */
export function Reactions({
  list,
  userId,
  onSelect
}: {
  list?: Reaction[]
  userId?: number
  onSelect: (value: number) => void
}) {
  const shown = list?.filter(item => item.users.length)
  if (!shown?.length || !settings.value.hasReactions) return null
  return (
    <div class='reactions'>
      {shown.map(({ value, users }) => (
        <button
          key={value}
          class='reaction'
          data-active={users.some(user => user.id === userId)}
          onClick={event => {
            event.stopPropagation()
            onSelect(value)
          }}
        >
          <img src={reactionUrl(value)} alt='' width='18' height='18' />
          {users.length}
        </button>
      ))}
    </div>
  )
}

export interface Option<T> {
  value: T
  label: string
}

export function Segments<T>({
  options,
  value,
  onChange
}: {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div class='segments'>
      {options.map(option => (
        <button
          key={option.label}
          data-active={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export const Switch = ({
  isOn,
  onChange,
  label
}: {
  isOn: boolean
  onChange: (isOn: boolean) => void
  label: string
}) => (
  <button
    class='switch'
    role='switch'
    aria-checked={isOn}
    aria-label={label}
    onClick={() => onChange(!isOn)}
  />
)
