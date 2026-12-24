/**
 * 不跟随跳转请求: 由 Worker 把 3xx 转为 200 + JSON {location}
 */
import { parseSetCookie } from '../../../runtime/network'
import { SET_COOKIE_HEADER } from '../../../runtime/protocol'

const nativeHttp = {
  async fetchNoRedirect(url, method, headers, body) {
    const response = await fetch(url, {
      method: method.toUpperCase(),
      headers: { ...headers, 'x-no-redirect': 'true' },
      body: /^(get|head)$/i.test(method) ? undefined : body ?? undefined
    })
    const result = {}
    response.headers.forEach((value, name) => (result[name] = value))
    const cookies = parseSetCookie(result[SET_COOKIE_HEADER])
    if (cookies.length) result['set-cookie'] = cookies.join(', ')
    return { status: response.status, headers: result, body: await response.text() }
  }
}

export const getNativeHttpModule = () => nativeHttp
