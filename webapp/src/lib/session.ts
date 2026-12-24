/** 登录状态: OAuth token 用于接口, cookie 用于只能通过网页提交的操作 */
import { computed } from '@preact/signals'
import { direct, ensureOk, finalUrlOf, HttpError, proxied, setCookiesOf } from './http'
import { persisted } from './store'
import type { Profile } from './types'

export const HOST = 'https://bgm.tv'
export const API = 'https://api.bgm.tv'
export const NEXT = 'https://next.bgm.tv'

/** 沿用原客户端的应用信息 */
const APP_ID = 'bgm8885c4d524cd61fc'
const APP_SECRET = '1da52e7834bbb73cca90302f9ddbc8dd'
const REDIRECT_URI = `${HOST}/dev/app`
const AUTHORIZE_URL = `${HOST}/oauth/authorize?client_id=${APP_ID}&response_type=code&redirect_uri=${REDIRECT_URI}`

const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 6.0; Nexus 5 Build/MRA58N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/78.0.3904.108 Mobile Safari/537.36'

const COOKIE_KEYS = [
  'chii_auth',
  'chii_cookietime',
  'chii_sec',
  'chii_sec_id',
  'chii_sid',
  'chii_theme'
]

type Cookies = Record<string, string>

export interface Session {
  accessToken: string
  refreshToken: string
  /** 过期时间, 毫秒 */
  expiresAt: number
  cookies: Cookies
  user: Profile
}

export const session = persisted<{ current: Session | null; isExpired: boolean }>('session', {
  current: null,
  isExpired: false
})

export const me = computed(() => session.value.current?.user || null)

const update = (patch: Partial<Session>) => {
  const { current } = session.value
  if (current) session.value = { ...session.value, current: { ...current, ...patch } }
}

const markExpired = () => {
  if (session.value.current) session.value = { ...session.value, isExpired: true }
}

export function logout() {
  session.value = { current: null, isExpired: false }
}

// ---------------------------------------------------------------- 网页请求

const stringify = (cookies: Cookies) =>
  Object.entries(cookies)
    .map(([key, value]) => `${key}=${value}`)
    .join('; ')

export const parseCookies = (value: string): Cookies =>
  Object.fromEntries(
    value
      .split(';')
      .map(pair => pair.trim().match(/^([^=]+)=(.*)$/))
      .filter(match => match && COOKIE_KEYS.includes(match[1]))
      .map(match => [match![1], match![2]])
  )

function mergeCookies(cookies: Cookies, response: Response): Cookies {
  const next = { ...cookies }
  setCookiesOf(response).forEach(item => {
    const pair = item.split(';')[0]
    const index = pair.indexOf('=')
    const key = pair.slice(0, index).trim()
    const value = pair.slice(index + 1).trim()
    if (!COOKIE_KEYS.includes(key)) return
    if (!value || value === 'delete' || value === 'deleted') delete next[key]
    else next[key] = value
  })
  return next
}

const NAVIGATE_HEADERS = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'zh-CN,zh;q=0.9',
  'Sec-Fetch-Site': 'same-origin',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-User': '?1'
}

interface WebOptions {
  form?: Record<string, string | number>
  headers?: Record<string, string>
  noRedirect?: boolean
}

const web = (path: string, cookies: Cookies, { form, headers, noRedirect }: WebOptions = {}) =>
  proxied(path.startsWith('http') ? path : HOST + path, {
    method: form ? 'POST' : 'GET',
    headers: {
      ...NAVIGATE_HEADERS,
      'User-Agent': USER_AGENT,
      Cookie: stringify(cookies),
      ...(form && {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: HOST,
        Referer: `${HOST}/`
      }),
      ...(noRedirect && { 'x-no-redirect': 'true' }),
      ...headers
    },
    body: form && new URLSearchParams(form as Record<string, string>).toString()
  })

/** 以登录身份请求 bgm.tv 网页 */
export async function webRequest(path: string, options: WebOptions = {}) {
  const { current } = session.value
  if (!current) throw new HttpError(401, '', HOST + path)
  const response = await web(path, current.cookies, options)
  const cookies = mergeCookies(current.cookies, response)
  if (stringify(cookies) !== stringify(current.cookies) && cookies.chii_auth) update({ cookies })
  return response
}

export const formhashOf = (html: string) =>
  html.match(/name="formhash"[^>]*value="([^"]+)"/)?.[1] ||
  html.match(/value="([^"]+)"[^>]*name="formhash"/)?.[1] ||
  html.match(/\/logout\/([\da-z]+)/)?.[1] ||
  ''

let formhash: Promise<string> | null = null

/** 网页表单的校验码, 同一次登录内不变 */
export function getFormhash() {
  formhash ||= (async () => {
    const html = await (await webRequest('/settings')).text()
    const value = formhashOf(html)
    if (!value) throw new Error('网页登录已过期, 请重新登录')
    return value
  })()
  formhash.catch(resetFormhash)
  return formhash
}

export function resetFormhash() {
  formhash = null
}

// ---------------------------------------------------------------- 登录

const redirectOf = async (response: Response) => {
  const header = response.headers.get('x-redirect-url')
  if (header) return header
  const text = await response.clone().text()
  if (text.trim().startsWith('{')) {
    try {
      return String(JSON.parse(text).location || '')
    } catch {}
  }
  return finalUrlOf(response)
}

const codeOf = (url: string) => url.match(/[?&]code=([^&#]+)/)?.[1] || ''

interface TokenResponse {
  access_token: string
  refresh_token: string
  expires_in: number
}

async function requestToken(params: Record<string, string>) {
  const url = `${HOST}/oauth/access_token`
  const response = await proxied(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': USER_AGENT
    },
    body: new URLSearchParams({
      client_id: APP_ID,
      client_secret: APP_SECRET,
      redirect_uri: REDIRECT_URI,
      ...params
    }).toString()
  })
  const data = (await (await ensureOk(response, url)).json()) as TokenResponse
  if (!data.access_token) throw new Error('没有取得访问令牌')
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000
  }
}

/** 用网页登录状态换取 token */
async function authorize(cookies: Cookies) {
  const page = await web(AUTHORIZE_URL, cookies, { noRedirect: true })
  let code = codeOf(await redirectOf(page))
  if (!code) {
    const hash = formhashOf(await page.text())
    if (!hash) throw new Error('授权页面打开失败, 请重试')
    const response = await web(AUTHORIZE_URL, cookies, {
      noRedirect: true,
      form: { formhash: hash, redirect_uri: '', client_id: APP_ID, submit: '授权' }
    })
    code = codeOf(await redirectOf(response))
  }
  if (!code) throw new Error('授权失败, 请重试')
  return requestToken({
    grant_type: 'authorization_code',
    code,
    state: String(Math.floor(Date.now() / 1000))
  })
}

/** 一次登录过程, 验证码与表单码绑定在同一个访客会话上 */
export class LoginFlow {
  private cookies: Cookies = { chii_theme: 'dark' }

  private hash = ''

  private async get(path: string) {
    const response = await web(path, this.cookies)
    this.cookies = mergeCookies(this.cookies, response)
    return response
  }

  /** 取得验证码图片 */
  async start() {
    // 登录页会被访客缓存, 设置页用于取得会话 cookie
    if (!this.cookies.chii_sid) await this.get('/settings')
    this.hash = formhashOf(await (await this.get(`/login?${Date.now()}`)).text())
    if (!this.hash) throw new Error('登录页面打开失败, 请重试')
    return this.refreshCaptcha()
  }

  async refreshCaptcha() {
    const response = await this.get(
      `/signup/captcha?${Date.now()}${1 + Math.floor(Math.random() * 6)}`
    )
    const blob = await response.blob()
    if (!blob.size || /text|json/.test(blob.type)) throw new Error('验证码加载失败')
    return URL.createObjectURL(blob)
  }

  async submit(email: string, password: string, captcha: string) {
    const response = await web('/FollowTheRabbit', this.cookies, {
      noRedirect: true,
      headers: { Referer: `${HOST}/login` },
      form: {
        formhash: this.hash,
        referer: `${HOST}/`,
        dreferer: `${HOST}/`,
        email,
        password,
        captcha_challenge_field: captcha,
        loginsubmit: '登录'
      }
    })
    this.cookies = mergeCookies(this.cookies, response)
    if (!this.cookies.chii_auth) {
      const html = await response.text()
      if (/验证码/.test(html)) throw new Error('验证码不正确')
      if (/请求来路不正确|验证字串不符/.test(html)) throw new Error('登录页面已过期, 请重试')
      const message = html.match(/<p class="text">([^<]+)/)?.[1]
      throw new Error(message?.trim() || '用户名或密码不正确')
    }

    const token = await authorize(this.cookies)
    const user = await fetchProfile(token.accessToken)
    formhash = null
    session.value = { current: { ...token, cookies: this.cookies, user }, isExpired: false }
  }
}

export async function fetchProfile(token: string): Promise<Profile> {
  const url = `${API}/v0/me`
  const response = await direct(url, { headers: { Authorization: `Bearer ${token}` } })
  const data = await (await ensureOk(response, url)).json()
  return {
    id: data.id,
    username: data.username,
    nickname: data.nickname,
    sign: data.sign || '',
    avatar: data.avatar
  }
}

export async function refreshProfile() {
  const { current } = session.value
  if (current) update({ user: await fetchProfile(await getToken()) })
}

// ---------------------------------------------------------------- token

/** 剩余时间不足时提前更新 */
const REFRESH_AHEAD = 24 * 60 * 60 * 1000

let renewing: Promise<string> | null = null

/** 更新 token: 先用 refresh_token, 失败时用网页登录状态重新授权 */
export function renewToken() {
  renewing ||= (async () => {
    const { current } = session.value
    if (!current) return ''
    try {
      const token = await requestToken({
        grant_type: 'refresh_token',
        refresh_token: current.refreshToken
      }).catch(error => {
        if (error instanceof HttpError && error.status === 0) throw error
        return authorize(current.cookies)
      })
      session.value = { current: { ...session.value.current!, ...token }, isExpired: false }
      return token.accessToken
    } catch (error) {
      if (!(error instanceof HttpError && (error.status === 0 || error.status >= 500))) {
        markExpired()
      }
      throw error
    }
  })().finally(() => (renewing = null))
  return renewing
}

export async function getToken() {
  const { current, isExpired } = session.value
  if (!current || isExpired) return ''
  const remaining = current.expiresAt - Date.now()
  if (remaining > REFRESH_AHEAD) return current.accessToken
  if (remaining > 0) {
    renewToken().catch(() => {})
    return current.accessToken
  }
  return renewToken().catch(() => '')
}
