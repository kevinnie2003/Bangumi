/**
 * 覆盖 fetch-polyfill: 上游依赖 React Native 的 Request / Response 实现
 *  - 浏览器的 Request 会丢弃 Cookie 与 Referer, 也没有 _bodyInit
 *  - 浏览器的 Response 会丢弃 set-cookie, 也没有 headers.map
 */
const NULL_BODY_STATUS = [204, 205, 304]

function parseHeaders(rawHeaders) {
  const headers = new Headers()
  const map = {}
  rawHeaders.split(/\r?\n/).forEach(line => {
    const index = line.indexOf(':')
    if (index <= 0) return
    const name = line.slice(0, index).trim().toLowerCase()
    const value = line.slice(index + 1).trim()
    headers.append(name, value)
    map[name] = name in map ? `${map[name]}, ${value}` : value
  })
  headers.map = map
  return headers
}

export default function fetchPolyfill(input, init = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()

    xhr.onload = () => {
      const { status, statusText, responseURL } = xhr
      const headers = parseHeaders(xhr.getAllResponseHeaders() || '')
      const body = xhr.responseType === 'blob' ? xhr.response : xhr.responseText
      const response = new Response(NULL_BODY_STATUS.includes(status) ? null : body, {
        status,
        statusText
      })
      Object.defineProperty(response, 'headers', { value: headers })
      Object.defineProperty(response, 'url', { value: responseURL })
      resolve(response)
    }
    xhr.onerror = () => reject(new TypeError('Network request onerror'))
    xhr.ontimeout = () => reject(new TypeError('Network request ontimeout'))

    xhr.open((init.method || 'GET').toUpperCase(), String(input), true)
    if (init.timeout) xhr.timeout = init.timeout
    xhr.withCredentials = init.credentials === 'include'
    xhr.responseType = init.responseType === 'blob' ? 'blob' : 'text'
    Object.entries(init.headers || {}).forEach(([name, value]) => {
      if (value !== undefined && value !== null) xhr.setRequestHeader(name, value)
    })
    xhr.send(init.body ?? null)
  })
}
