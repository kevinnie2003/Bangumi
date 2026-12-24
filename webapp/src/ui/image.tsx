/** 图片: 封面、头像、正文图片与查看器 */
import { useEffect, useRef, useState } from 'preact/hooks'
import { IMAGE_PREFIX } from '../lib/protocol'
import { Icon } from './icon'
import { openOverlay } from './overlay'

const secure = (url: string) => url.replace(/^\/\//, 'https://').replace(/^http:\/\//, 'https://')

/** 站内图片按需要的宽度取缩略图 */
export function sized(url: string, width: number) {
  const match = secure(url).match(
    /^(https:\/\/lain\.bgm\.tv)(?:\/r\/\d+(?:x\d+)?)?(\/pic\/(?:cover|crt|user)\/)[a-z](\/.*)$/
  )
  if (!match) return secure(url)
  const [, host, path, rest] = match
  const size = [100, 200, 400, 800].find(value => value >= width) || 800
  return `${host}/r/${size}${path}l${rest}`
}

/** 一行排列若干个封面时每个的宽度 */
export const columnWidth = (columns: number) =>
  Math.floor((Math.min(window.innerWidth, 640) - 32 - 10 * (columns - 1)) / columns)

interface CoverProps {
  src?: string
  /** 显示宽度 */
  width: number
  /** 高与宽的比例 */
  ratio?: number
  class?: string
  isZoomable?: boolean
  isEager?: boolean
}

export function Cover({
  src,
  width,
  ratio = 1.4,
  class: className = '',
  isZoomable,
  isEager
}: CoverProps) {
  const [isFailed, setIsFailed] = useState(false)
  useEffect(() => setIsFailed(false), [src])
  return (
    <span
      class={`cover ${className}`}
      style={{ width, height: Math.round(width * ratio) }}
      onClick={
        isZoomable && src
          ? event => {
              event.stopPropagation()
              viewImage(src)
            }
          : undefined
      }
    >
      {src && !isFailed && (
        <img
          // loading 须在 src 之前设置, 否则不会延迟加载
          loading={isEager ? 'eager' : 'lazy'}
          decoding='async'
          src={sized(src, width * 2)}
          alt=''
          onError={() => setIsFailed(true)}
        />
      )}
    </span>
  )
}

export const Avatar = ({
  src,
  size = 40,
  class: className = ''
}: {
  src?: string
  size?: number
  class?: string
}) => <Cover src={src} width={size} ratio={1} class={`avatar ${className}`} />

/** 需要来源地址才能访问的图床经 Worker 转发 */
const viaWorker = (url: string) =>
  url.replace(/^https?:\/\//, scheme => `${IMAGE_PREFIX}${scheme.slice(0, -3)}/`)

/** 正文中的外部图片 */
export function RemoteImage({ src, isShown }: { src: string; isShown: boolean }) {
  const [state, setState] = useState<'hidden' | 'direct' | 'proxied' | 'failed'>(
    isShown ? 'direct' : 'hidden'
  )
  const url = secure(src)
  if (!/^https:/.test(url)) return null
  if (state === 'hidden' || state === 'failed') {
    return (
      <button
        class='image-placeholder'
        onClick={event => {
          event.stopPropagation()
          setState('direct')
        }}
      >
        <Icon name='image' size={18} />
        {state === 'failed' ? '图片加载失败, 点按重试' : '点按显示图片'}
      </button>
    )
  }
  const target = state === 'direct' ? url : viaWorker(url)
  return (
    <img
      class='bbcode-image'
      loading='lazy'
      decoding='async'
      src={target}
      alt=''
      onError={() => setState(state === 'direct' ? 'proxied' : 'failed')}
      onClick={event => {
        event.stopPropagation()
        viewImage(target, true)
      }}
    />
  )
}

const MAX_SCALE = 5

/** 全屏查看: 双指或双击放大, 拖动, 点按或下滑关闭 */
export const viewImage = (src: string, isOriginal = false) =>
  openOverlay(close => <Viewer src={isOriginal ? src : sized(src, 800)} onClose={close} />)

function Viewer({ src, onClose }: { src: string; onClose: () => void }) {
  const [isClosing, setIsClosing] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)

  const close = () => {
    setIsClosing(true)
    setTimeout(onClose, 200)
  }

  useEffect(() => {
    const element = frame.current!
    let x = 0
    let y = 0
    let scale = 1
    let start: {
      points: [number, number][]
      x: number
      y: number
      scale: number
      time: number
    } | null = null
    let isMoved = false
    let lastTap = 0
    let tapTimer = 0

    const apply = (isAnimated: boolean) => {
      const { style } = image.current!
      style.transition = isAnimated ? 'transform 0.25s' : 'none'
      style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`
      element.style.setProperty(
        '--dim',
        String(scale > 1 ? 1 : Math.max(0.3, 1 - Math.abs(y) / 400))
      )
    }
    const clamp = () => {
      const limitX = Math.max(0, (image.current!.offsetWidth * scale - element.offsetWidth) / 2)
      const limitY = Math.max(0, (image.current!.offsetHeight * scale - element.offsetHeight) / 2)
      x = Math.min(limitX, Math.max(-limitX, x))
      y = Math.min(limitY, Math.max(-limitY, y))
    }
    const pointsOf = (event: TouchEvent) =>
      Array.from(event.touches, touch => [touch.clientX, touch.clientY] as [number, number])
    const centerOf = (points: [number, number][]) => [
      points.reduce((sum, point) => sum + point[0], 0) / points.length,
      points.reduce((sum, point) => sum + point[1], 0) / points.length
    ]
    const distanceOf = ([a, b]: [number, number][]) => Math.hypot(a[0] - b[0], a[1] - b[1])

    const begin = (event: TouchEvent) => {
      start = { points: pointsOf(event), x, y, scale, time: event.timeStamp }
    }
    const handleStart = (event: TouchEvent) => {
      if (event.touches.length === 1) isMoved = false
      begin(event)
    }
    const handleMove = (event: TouchEvent) => {
      event.preventDefault()
      const points = pointsOf(event)
      if (!start || points.length !== start.points.length) return begin(event)
      const [fromX, fromY] = centerOf(start.points)
      const [toX, toY] = centerOf(points)
      if (points.length > 1) {
        isMoved = true
        const next = Math.min(
          MAX_SCALE,
          Math.max(0.6, (start.scale * distanceOf(points)) / distanceOf(start.points))
        )
        const ratio = next / start.scale
        const originX = fromX - element.offsetWidth / 2
        const originY = fromY - element.offsetHeight / 2
        x = originX - (originX - start.x) * ratio + toX - fromX
        y = originY - (originY - start.y) * ratio + toY - fromY
        scale = next
      } else {
        if (Math.hypot(toX - fromX, toY - fromY) > 8) isMoved = true
        x = scale > 1 ? start.x + toX - fromX : 0
        y = start.y + toY - fromY
      }
      apply(false)
    }
    const handleEnd = (event: TouchEvent) => {
      if (event.touches.length) return begin(event)
      if (!isMoved) {
        const time = event.timeStamp
        event.preventDefault()
        clearTimeout(tapTimer)
        if (time - lastTap < 280) {
          scale = scale > 1 ? 1 : 2.5
          x = y = 0
          apply(true)
        } else {
          tapTimer = window.setTimeout(close, 280)
        }
        lastTap = time
        return
      }
      if (scale <= 1) {
        if (Math.abs(y) > 100) return close()
        scale = 1
      }
      clamp()
      apply(true)
    }
    element.addEventListener('touchstart', handleStart, { passive: true })
    element.addEventListener('touchmove', handleMove, { passive: false })
    element.addEventListener('touchend', handleEnd)
    return () => {
      clearTimeout(tapTimer)
      element.removeEventListener('touchstart', handleStart)
      element.removeEventListener('touchmove', handleMove)
      element.removeEventListener('touchend', handleEnd)
    }
  }, [])

  return (
    <div ref={frame} class='viewer' data-closing={isClosing} onClick={close}>
      {!isLoaded && <span class='spinner' />}
      <img
        ref={image}
        src={src}
        alt=''
        data-loaded={isLoaded}
        onLoad={() => setIsLoaded(true)}
        onError={() => setIsLoaded(true)}
      />
    </div>
  )
}
