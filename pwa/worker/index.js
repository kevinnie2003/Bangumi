/**
 * Cloudflare Worker: 托管 PWA 静态资源, 并把 App 的请求转发到上游
 *
 * 环境变量 (均可选):
 *  - ACCESS_PASSWORD 访问口令 (机密), 设置后需先输入口令才能使用转发
 *  - EXTRA_HOSTS     额外允许转发的域名, 英文逗号分隔
 */
import {
  APP_HEADER,
  AUTH_PATH,
  AUTH_REQUIRED_HEADER,
  CALENDAR_PATH,
  FINAL_URL_HEADER,
  FORWARD_PREFIX,
  FRAME_PREFIX,
  IMAGE_PREFIX,
  IMAGE_REFERER_PARAM,
  PROXY_PREFIX,
  RENAMED_HEADERS,
  SET_COOKIE_HEADER
} from '../runtime/protocol'
import { createICS } from '../runtime/ics'
import { handleAuth, isAuthorized } from './auth'
import { ALLOWED_HOSTS } from './hosts'
import { createFrameResponse } from './frame'

const MAX_REDIRECTS = 5
const REDIRECT_STATUS = [301, 302, 303, 307, 308]

/** 不向上游透传的请求头 */
const DROPPED_REQUEST_HEADERS =
  /^(host|cookie|origin|referer|connection|accept-encoding|content-length|priority|forwarded|x-real-ip|x-no-redirect|x-bgm-pwa|cdn-loop|sec-.*|cf-.*|x-forwarded-.*|x-fwd-.*)$/

/** 不向浏览器透传的响应头 */
const DROPPED_RESPONSE_HEADERS = [
  'set-cookie',
  'set-cookie2',
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'content-security-policy',
  'content-security-policy-report-only',
  'cross-origin-embedder-policy',
  'cross-origin-opener-policy',
  'cross-origin-resource-policy',
  'x-frame-options',
  'strict-transport-security',
  'clear-site-data',
  'www-authenticate',
  'alt-svc',
  'nel',
  'report-to',
  'reporting-endpoints',
  'refresh',
  'link'
]

const text = (message, status) =>
  new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
  })

export function isAllowedHost(host, env = {}) {
  const hostname = host.toLowerCase().replace(/:\d+$/, '')
  const extra = String(env.EXTRA_HOSTS || '')
    .split(',')
    .map(item => item.trim().toLowerCase())
    .filter(Boolean)
  return [...ALLOWED_HOSTS, ...extra].some(
    item => hostname === item || hostname.endsWith(`.${item}`)
  )
}

/** 从转发地址还原上游地址, 不合法时返回 null */
export function parseUpstream(url, prefix) {
  const match = url.pathname.slice(prefix.length).match(/^(https?)\/([^/]+)(\/.*)?$/)
  if (!match) return null
  try {
    const upstream = new URL(`${match[1]}://${match[2]}`)
    if (upstream.username || upstream.password) return null
    // 逐段拼接而不是交给 URL 解析, 保留原始编码
    return new URL(`${upstream.origin}${match[3] || '/'}${url.search}`)
  } catch {
    return null
  }
}

function buildHeaders(request) {
  const headers = new Headers()
  request.headers.forEach((value, name) => {
    if (!DROPPED_REQUEST_HEADERS.test(name)) headers.set(name, value)
  })
  for (const name of RENAMED_HEADERS) {
    const value = request.headers.get(`${FORWARD_PREFIX}${name}`)
    if (value) headers.set(name, value)
  }
  return headers
}

/** 合并跳转途中下发的 cookie, 保证后续跳转与原生网络层表现一致 */
function mergeCookies(cookie, setCookies) {
  const jar = new Map()
  for (const pair of [...String(cookie || '').split(';'), ...setCookies.map(i => i.split(';')[0])]) {
    const index = pair.indexOf('=')
    if (index > 0) jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim())
  }
  return Array.from(jar, ([key, value]) => `${key}=${value}`).join('; ')
}

const getSetCookies = response => response.headers.getSetCookie?.() || []

/** 请求上游并逐跳跟随跳转: 每一跳都校验域名, 跨站时不携带凭据 */
async function fetchUpstream(upstream, init, env, follow = true) {
  let url = upstream
  let { method, body, headers } = init
  const setCookies = []

  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const response = await fetch(url.href, { method, headers, body, redirect: 'manual' })
    const current = getSetCookies(response)
    setCookies.push(...current)

    const location = response.headers.get('location')
    if (!REDIRECT_STATUS.includes(response.status) || !location) {
      return { response, url, setCookies }
    }

    const next = new URL(location, url)
    if (!follow) return { response, url, setCookies, location: next.href }
    if (!isAllowedHost(next.host, env)) return { response, url: next, setCookies, blocked: true }
    await response.body?.cancel()

    headers = new Headers(headers)
    if (next.host !== url.host) {
      headers.delete('authorization')
      headers.delete('cookie')
    } else if (current.length) {
      headers.set('cookie', mergeCookies(headers.get('cookie'), current))
    }
    if (response.status === 303 || (response.status <= 302 && method === 'POST')) {
      method = 'GET'
      body = undefined
      headers.delete('content-type')
    }
    // 307 / 308 需要重放请求体, 流式请求体已被消费
    if (body && typeof body !== 'string' && !(body instanceof ArrayBuffer)) {
      return { response: text('Redirect with body is not supported', 502), url: next, setCookies }
    }
    url = next
  }
  return { response: text('Too many redirects', 502), url, setCookies }
}

function buildResponseHeaders(response, url, setCookies) {
  const headers = new Headers(response.headers)
  DROPPED_RESPONSE_HEADERS.forEach(name => headers.delete(name))
  headers.set(FINAL_URL_HEADER, url.href)
  if (setCookies.length) {
    headers.set(SET_COOKIE_HEADER, encodeURIComponent(JSON.stringify(setCookies)))
  }
  headers.set('X-Content-Type-Options', 'nosniff')
  // 上游内容与应用同源, 直接打开转发地址时不允许执行脚本
  headers.set('Content-Security-Policy', "sandbox; default-src 'none'")
  headers.set('Cache-Control', 'no-store')
  return headers
}

async function handleProxy(request, url, env) {
  if (request.headers.get(APP_HEADER) !== '1') return text('Forbidden', 403)

  const upstream = parseUpstream(url, PROXY_PREFIX)
  if (!upstream) return text('Bad upstream', 400)
  if (!isAllowedHost(upstream.host, env)) {
    return text(`域名 ${upstream.host} 不在转发白名单内, 可通过 EXTRA_HOSTS 添加`, 403)
  }

  const noRedirect = request.headers.has('x-no-redirect')
  const hasBody = !['GET', 'HEAD'].includes(request.method)
  const result = await fetchUpstream(
    upstream,
    {
      method: request.method,
      headers: buildHeaders(request),
      body: hasBody ? await request.arrayBuffer() : undefined
    },
    env,
    !noRedirect
  )
  const headers = buildResponseHeaders(result.response, result.url, result.setCookies)

  // 与上游反代节点的约定一致: 3xx 转为 200 + JSON { location }
  if (result.location) {
    headers.set('Content-Type', 'application/json; charset=utf-8')
    headers.set('x-redirect-url', result.location)
    headers.delete('location')
    return new Response(JSON.stringify({ location: result.location }), { status: 200, headers })
  }

  // 跳转到白名单之外: 停在这一跳, 最终地址交给客户端判断 (如 OAuth 回调)
  if (result.blocked) {
    headers.delete('location')
    return new Response('', { status: 200, headers })
  }

  const { status, statusText } = result.response
  const nullBody = [101, 204, 205, 304].includes(status)
  return new Response(nullBody ? null : result.response.body, { status, statusText, headers })
}

async function handleImage(request, url, env) {
  if (request.method !== 'GET') return text('Method Not Allowed', 405)
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return text('Forbidden', 403)

  const referer = url.searchParams.get(IMAGE_REFERER_PARAM)
  const clean = new URL(url)
  clean.search = clean.search
    .slice(1)
    .split('&')
    .filter(item => item && !item.startsWith(`${IMAGE_REFERER_PARAM}=`))
    .join('&')

  const upstream = parseUpstream(clean, IMAGE_PREFIX)
  if (!upstream) return text('Bad upstream', 400)
  if (!isAllowedHost(upstream.host, env)) return text('Forbidden', 403)

  const headers = new Headers({
    Accept: request.headers.get('accept') || 'image/*',
    'User-Agent': request.headers.get('user-agent') || 'Mozilla/5.0'
  })
  if (referer) headers.set('Referer', referer)

  const { response } = await fetchUpstream(upstream, { method: 'GET', headers }, env)
  const type = response.headers.get('content-type') || ''
  if (!response.ok || !/^(image\/|application\/octet-stream)/i.test(type)) {
    await response.body?.cancel()
    return text('Not an image', response.ok ? 415 : response.status)
  }
  return new Response(response.body, {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=2592000',
      'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff'
    }
  })
}

async function handleFrame(request, url, env) {
  if (request.method !== 'GET') return text('Method Not Allowed', 405)
  // 只允许作为本应用的 iframe 打开
  const dest = request.headers.get('sec-fetch-dest')
  if (dest && dest !== 'iframe') return text('Forbidden', 403)

  const upstream = parseUpstream(url, FRAME_PREFIX)
  if (!upstream) return text('Bad upstream', 400)
  if (!isAllowedHost(upstream.host, env)) return text('Forbidden', 403)

  const headers = new Headers({
    Accept: 'text/html,*/*;q=0.8',
    'User-Agent': request.headers.get('user-agent') || 'Mozilla/5.0'
  })
  const { response, url: finalUrl } = await fetchUpstream(upstream, { method: 'GET', headers }, env)
  return createFrameResponse(response, finalUrl)
}

/** 日历文件: 内容全部来自参数, 不访问上游; 系统内置浏览器打开时带不上口令 */
function handleCalendar(url) {
  let ics = null
  try {
    ics = createICS(JSON.parse(url.searchParams.get('e')))
  } catch {}
  if (!ics) return text('参数不合法', 400)

  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="bangumi.ics"',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store'
    }
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const { pathname } = url

    if (pathname === AUTH_PATH) return handleAuth(request, env)
    if (pathname === CALENDAR_PATH) return handleCalendar(url)

    const handler = pathname.startsWith(PROXY_PREFIX)
      ? handleProxy
      : pathname.startsWith(IMAGE_PREFIX)
      ? handleImage
      : pathname.startsWith(FRAME_PREFIX)
      ? handleFrame
      : null
    if (!handler) return env.ASSETS.fetch(request)

    if (!(await isAuthorized(request, env))) {
      const response = text('需要访问口令', 401)
      response.headers.set(AUTH_REQUIRED_HEADER, 'required')
      return response
    }

    try {
      return await handler(request, url, env)
    } catch (error) {
      console.error(pathname, error)
      return text('上游请求失败', 502)
    }
  }
}
