/**
 * 网络垫片: 让 App 内的 XMLHttpRequest / fetch 表现得像原生环境
 *  - 跨域请求改写为同源的 Worker 转发地址
 *  - Cookie / User-Agent / Referer 等浏览器禁止设置的请求头改名携带, 由 Worker 还原
 *  - responseURL 与 Set-Cookie 还原为上游的值
 */
import {
  APP_HEADER,
  AUTH_PATH,
  AUTH_REQUIRED_HEADER,
  FINAL_URL_HEADER,
  FORWARD_PREFIX,
  PROXY_PREFIX,
  RENAMED_HEADERS,
  SET_COOKIE_HEADER
} from './protocol'

/** 由浏览器或 Worker 自行决定, 直接忽略的请求头 */
const IGNORED_HEADERS = new Set([
  'accept-charset',
  'accept-encoding',
  'connection',
  'content-length',
  'host',
  'keep-alive',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'via'
])

/** 请求头只允许 Latin-1, 其余字符转为 URI 编码 */
const toHeaderValue = value =>
  String(value)
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\x7e\xa0-\xff]+/g, encodeURIComponent)

/** 把上游地址改写为转发地址, 无需转发时返回 null */
export function toProxyUrl(input, prefix = PROXY_PREFIX, base = window.location) {
  let url
  try {
    url = new URL(String(input), base.href)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.origin === base.origin) return null
  return `${prefix}${url.protocol.slice(0, -1)}/${url.host}${url.pathname}${url.search}`
}

/** 改写单个请求头, 返回 null 表示丢弃 */
export function toProxyHeader(name, value) {
  const key = String(name).toLowerCase()
  if (IGNORED_HEADERS.has(key) || value === undefined || value === null) return null
  if (RENAMED_HEADERS.includes(key)) return [`${FORWARD_PREFIX}${key}`, toHeaderValue(value)]
  return [String(name), toHeaderValue(value)]
}

/** 解析转发响应里的 Set-Cookie */
export function parseSetCookie(value) {
  if (!value) return []
  try {
    return JSON.parse(decodeURIComponent(value))
  } catch {
    return []
  }
}

let redirecting = false

/** Worker 要求访问口令时跳转到口令页 */
function checkAuth(required) {
  if (!required || redirecting) return
  redirecting = true
  window.location.replace(AUTH_PATH)
}

function installXHR() {
  const NativeXHR = window.XMLHttpRequest

  class ProxyXHR extends NativeXHR {
    open(method, url, async = true, ...rest) {
      const proxyUrl = toProxyUrl(url)
      this._upstreamUrl = proxyUrl ? String(url) : null
      super.open(method, proxyUrl || url, async, ...rest)
      if (proxyUrl) {
        super.setRequestHeader(APP_HEADER, '1')
        this.addEventListener('readystatechange', () => {
          if (this.readyState === 2) checkAuth(super.getResponseHeader(AUTH_REQUIRED_HEADER))
        })
      }
    }

    setRequestHeader(name, value) {
      if (!this._upstreamUrl) {
        super.setRequestHeader(name, value)
        return
      }
      const header = toProxyHeader(name, value)
      if (header) super.setRequestHeader(header[0], header[1])
    }

    get responseURL() {
      if (!this._upstreamUrl) return super.responseURL
      if (this.readyState < 2) return ''
      return super.getResponseHeader(FINAL_URL_HEADER) || this._upstreamUrl
    }

    /** React Native 的 XHR 内部字段: 二进制响应为 base64, 其余为文本 */
    get _response() {
      if (this.responseType !== 'arraybuffer') return this.responseType ? '' : this.responseText
      const bytes = new Uint8Array(this.response || 0)
      let binary = ''
      bytes.forEach(byte => (binary += String.fromCharCode(byte)))
      return btoa(binary)
    }

    getResponseHeader(name) {
      if (this._upstreamUrl && String(name).toLowerCase() === 'set-cookie') {
        return parseSetCookie(super.getResponseHeader(SET_COOKIE_HEADER)).join(', ') || null
      }
      return super.getResponseHeader(name)
    }

    getAllResponseHeaders() {
      const headers = super.getAllResponseHeaders()
      if (!this._upstreamUrl) return headers
      const cookies = parseSetCookie(super.getResponseHeader(SET_COOKIE_HEADER))
      if (!cookies.length) return headers
      return `${headers}set-cookie: ${cookies.join(', ')}\r\n`
    }
  }

  window.XMLHttpRequest = ProxyXHR
}

function installFetch() {
  const nativeFetch = window.fetch.bind(window)

  window.fetch = async (input, init) => {
    const request = typeof Request !== 'undefined' && input instanceof Request ? input : null
    const proxyUrl = toProxyUrl(request ? request.url : input)
    if (!proxyUrl) return nativeFetch(input, init)

    // init.headers 需要取原始值: 传给 Request / Headers 后禁止头已被浏览器丢弃
    const source = init?.headers || request?.headers
    const entries = !source
      ? []
      : typeof source.forEach === 'function' && !Array.isArray(source)
      ? Array.from(source.entries())
      : Array.isArray(source)
      ? source
      : Object.entries(source)
    const headers = { [APP_HEADER]: '1' }
    entries.forEach(([name, value]) => {
      const header = toProxyHeader(name, value)
      if (header) headers[header[0]] = header[1]
    })

    const method = init?.method || request?.method || 'GET'
    const response = await nativeFetch(proxyUrl, {
      ...init,
      method,
      headers,
      body:
        init?.body ?? (request && !/^(GET|HEAD)$/i.test(method) ? await request.blob() : undefined),
      credentials: 'same-origin',
      mode: 'same-origin',
      signal: init?.signal || request?.signal
    })
    checkAuth(response.headers.get(AUTH_REQUIRED_HEADER))

    Object.defineProperty(response, 'url', {
      value: response.headers.get(FINAL_URL_HEADER) || String(request ? request.url : input)
    })
    return response
  }
}

if (typeof window !== 'undefined' && !window.__BGM_PWA_NETWORK__) {
  window.__BGM_PWA_NETWORK__ = true
  installXHR()
  installFetch()
}
