/** 网络请求: 支持跨域的接口由浏览器直连, 其余经同源的 Worker 转发 */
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

export class HttpError extends Error {
  readonly path: string

  constructor(readonly status: number, readonly body: string, url: string) {
    super(HttpError.describe(status, body))
    this.path = new URL(url).pathname
  }

  private static describe(status: number, body: string) {
    if (status === 0) return '网络连接失败'
    try {
      const { message, description } = JSON.parse(body)
      if (message || description) return String(description || message)
    } catch {}
    if (status === 404) return '内容不存在或已被删除'
    if (status === 401) return '需要登录'
    if (status === 403) return '没有权限'
    if (status >= 500) return '服务器暂时不可用'
    return `请求失败 ${status}`
  }
}

export interface RequestOptions {
  method?: string
  headers?: Record<string, string>
  body?: string
  timeout?: number
}

const TIMEOUT = 20000

/** 直连多久没有响应时改走转发 */
const DIRECT_TIMEOUT = 8000

async function send(url: string, target: string, options: RequestOptions) {
  try {
    return await fetch(target, {
      method: options.method || 'GET',
      headers: options.headers,
      body: options.body,
      cache: 'no-store',
      signal: AbortSignal.timeout(options.timeout || TIMEOUT)
    })
  } catch {
    throw new HttpError(0, '', url)
  }
}

/** 请求头只允许 Latin-1, 其余字符转为 URI 编码 */
const toHeaderValue = (value: string) =>
  value.replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e\xa0-\xff]+/g, encodeURIComponent)

/** 经 Worker 转发 */
export async function proxied(url: string, options: RequestOptions = {}) {
  const { protocol, host, pathname, search } = new URL(url)
  const headers: Record<string, string> = { [APP_HEADER]: '1' }
  Object.entries(options.headers || {}).forEach(([name, value]) => {
    const key = name.toLowerCase()
    headers[RENAMED_HEADERS.includes(key) ? `${FORWARD_PREFIX}${key}` : name] = toHeaderValue(value)
  })

  const target = `${PROXY_PREFIX}${protocol.slice(0, -1)}/${host}${pathname}${search}`
  const response = await send(url, target, { ...options, headers })
  if (response.headers.get(AUTH_REQUIRED_HEADER)) {
    location.replace(`${AUTH_PATH}?to=${encodeURIComponent(location.pathname)}`)
    // 等待页面跳转
    await new Promise(() => {})
  }
  return response
}

export const finalUrlOf = (response: Response) => response.headers.get(FINAL_URL_HEADER) || ''

export function setCookiesOf(response: Response): string[] {
  try {
    return JSON.parse(decodeURIComponent(response.headers.get(SET_COOKIE_HEADER) || '[]'))
  } catch {
    return []
  }
}

let isDirectBlocked = false

/** 浏览器直连, 所在网络无法直连时改走转发 */
export async function direct(url: string, options: RequestOptions = {}) {
  if (isDirectBlocked) return proxied(url, options)
  try {
    return await send(url, url, { ...options, timeout: DIRECT_TIMEOUT })
  } catch (error) {
    if (!navigator.onLine) throw error
    const response = await proxied(url, options)
    isDirectBlocked = true
    return response
  }
}

export async function ensureOk(response: Response, url: string) {
  if (response.ok) return response
  throw new HttpError(response.status, await response.text().catch(() => ''), url)
}
