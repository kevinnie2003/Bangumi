/**
 * expo-image 替身: 直接使用 <img>, 由浏览器负责懒加载、解码与缓存
 */
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native-web'
import { getAssetByID } from 'react-native-web/dist/modules/AssetRegistry'
import { IMAGE_PREFIX, IMAGE_REFERER_PARAM } from '../runtime/protocol'
import { toProxyUrl } from '../runtime/network'

const POSITION = { width: '100%', height: '100%' }

/** 图床需要 Referer 时经 Worker 转发, 其余直连 */
function withReferer(uri, headers) {
  const referer = headers?.Referer || headers?.referer
  if (!referer || /^https?:\/\/([\w-]+\.)*(bgm\.tv|bangumi\.tv|chii\.in)(\/|$)/i.test(referer)) return uri
  const proxied = toProxyUrl(uri, IMAGE_PREFIX)
  if (!proxied) return uri
  return `${proxied}${proxied.includes('?') ? '&' : '?'}${IMAGE_REFERER_PARAM}=${encodeURIComponent(referer)}`
}

export function resolveSource(source) {
  if (!source) return ''
  if (typeof source === 'number') {
    const asset = getAssetByID(source)
    if (!asset) return ''
    const scale = asset.scales?.[asset.scales.length - 1] || 1
    const suffix = scale === 1 ? '' : `@${scale}x`
    return asset.uri || `${asset.httpServerLocation}/${asset.name}${suffix}.${asset.type}`
  }
  if (typeof source === 'string') return resolveUri(source)
  if (Array.isArray(source)) return resolveSource(source[0])
  if (source.default) return resolveSource(source.default)
  return withReferer(resolveUri(source.uri), source.headers)
}

/** 协议相对地址补全为 https, http 图片在 https 页面会被拦截, 统一升级 */
const resolveUri = uri =>
  typeof uri !== 'string' ? '' : uri.replace(/^(http:)?\/\//, 'https://')

/** 读取图片原始尺寸, 失败时给出错误信息 */
export function getImageSize(source, success, failure) {
  const src = resolveSource(source)
  const image = new window.Image()
  image.referrerPolicy = 'no-referrer'
  image.onload = () => success?.(image.naturalWidth, image.naturalHeight)
  image.onerror = () => failure?.(new Error(`图片加载失败: ${src}`))
  image.src = src
}

/**
 * 同一帧内完成加载的图片合并通知
 *
 * 上游对每张图片同步更新一次, 长列表从缓存加载几十张时会超出 React 的连续更新上限
 */
let settled = []
function notifySettled(callback) {
  settled.push(callback)
  if (settled.length > 1) return
  requestAnimationFrame(() => {
    const callbacks = settled
    settled = []
    callbacks.forEach(item => item())
  })
}

export function Image({
  ref,
  style,
  source,
  contentFit = 'cover',
  contentPosition = 'center',
  blurRadius,
  tintColor,
  transition,
  priority,
  placeholder,
  accessibilityLabel,
  alt,
  draggable = false,
  onLoad,
  onLoadStart,
  onLoadEnd,
  onError,
  onDisplay,
  onProgress,
  cachePolicy,
  recyclingKey,
  allowDownscaling,
  autoplay,
  children,
  ...other
}) {
  const src = resolveSource(source)
  const duration = typeof transition === 'number' ? transition : transition?.duration || 0
  const [loaded, setLoaded] = useState(!duration)
  const imageRef = useRef(null)

  const handlers = useRef({})
  handlers.current = { onLoad, onLoadEnd, onError, onDisplay }

  useEffect(() => {
    if (src) onLoadStart?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src])

  const handleLoad = event => {
    const { naturalWidth: width, naturalHeight: height } = event.currentTarget
    notifySettled(() => {
      setLoaded(true)
      handlers.current.onLoad?.({ cacheType: 'none', source: { url: src, width, height } })
      handlers.current.onLoadEnd?.()
      handlers.current.onDisplay?.()
    })
  }
  const handleError = () => {
    notifySettled(() => {
      handlers.current.onError?.({ error: `图片加载失败: ${src}` })
      handlers.current.onLoadEnd?.()
    })
  }

  const flat = StyleSheet.flatten(style) || {}
  const imageStyle = {
    ...POSITION,
    display: 'block',
    objectFit: contentFit,
    objectPosition: contentPosition,
    opacity: loaded ? 1 : 0,
    transition: duration ? `opacity ${duration}ms` : undefined
  }
  if (blurRadius) {
    // 模糊会让边缘变透明, 放大一圈后由容器裁切
    imageStyle.filter = `blur(${blurRadius}px)`
    imageStyle.transform = `scale(${1 + blurRadius / 80})`
  }

  // 着色: 用图片本身作遮罩, 填充纯色
  const mask = tintColor && {
    ...POSITION,
    backgroundColor: tintColor,
    maskImage: `url("${src}")`,
    WebkitMaskImage: `url("${src}")`,
    maskSize: contentFit === 'fill' ? '100% 100%' : contentFit,
    WebkitMaskSize: contentFit === 'fill' ? '100% 100%' : contentFit,
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    maskPosition: 'center',
    WebkitMaskPosition: 'center'
  }

  return (
    <View ref={ref} {...other} style={[styles.container, flat]}>
      {!!src &&
        (mask ? (
          <div style={mask} />
        ) : (
          <img
            key={src}
            ref={imageRef}
            src={src}
            alt={alt || accessibilityLabel || ''}
            draggable={draggable}
            loading={priority === 'high' ? 'eager' : 'lazy'}
            fetchPriority={priority === 'high' ? 'high' : 'auto'}
            decoding='async'
            referrerPolicy='no-referrer'
            style={imageStyle}
            onLoad={handleLoad}
            onError={handleError}
          />
        ))}
      {children}
    </View>
  )
}

Image.clearMemoryCache = async () => true
Image.clearDiskCache = async () => true
Image.getCachePathAsync = async () => null
Image.configureCache = () => {}
Image.prefetch = async urls => {
  ;[].concat(urls).forEach(url => {
    const image = new window.Image()
    image.referrerPolicy = 'no-referrer'
    image.src = resolveUri(url)
  })
  return true
}

export const ImageBackground = ({ style, imageStyle, children, ...props }) => (
  <View style={style}>
    <Image {...props} style={[StyleSheet.absoluteFill, imageStyle]} />
    {children}
  </View>
)

const styles = StyleSheet.create({
  container: { overflow: 'hidden' }
})
