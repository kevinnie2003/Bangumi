/**
 * Worker 单测: node --test tests/worker.test.mjs
 */
import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { ASSETS, loadWorker } from './server.mjs'

const worker = await loadWorker()
const nativeFetch = globalThis.fetch
const ORIGIN = 'https://pwa.example.com'

let calls
let responses
beforeEach(() => {
  calls = []
  responses = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, ...init, headers: new Headers(init.headers) })
    const next = responses.shift()
    return next ? next() : new Response('ok', { headers: { 'Content-Type': 'text/html' } })
  }
})
afterEach(() => {
  globalThis.fetch = nativeFetch
})

const request = (path, { app = true, headers, env, ...init } = {}) =>
  worker.fetch(
    new Request(`${ORIGIN}${path}`, {
      ...init,
      headers: { ...(app ? { 'x-bgm-pwa': '1' } : {}), ...headers }
    }),
    { ASSETS, ...env }
  )

test('转发: 还原被浏览器禁止的请求头, 不泄露本站信息', async () => {
  const response = await request('/_proxy/https/bgm.tv/subject/8?a=%E4%B8%AD&b=1', {
    headers: {
      cookie: 'bgm_pwa_auth=secret',
      origin: ORIGIN,
      referer: `${ORIGIN}/`,
      'cf-connecting-ip': '1.2.3.4',
      'x-forwarded-for': '1.2.3.4',
      'x-fwd-cookie': 'chii_sid=1',
      'x-fwd-user-agent': 'UA',
      'x-fwd-referer': 'https://bgm.tv/login',
      'x-fwd-sec-fetch-mode': 'navigate',
      authorization: 'Bearer t'
    }
  })
  assert.equal(response.status, 200)
  const [{ url, headers }] = calls
  assert.equal(url, 'https://bgm.tv/subject/8?a=%E4%B8%AD&b=1')
  assert.equal(headers.get('cookie'), 'chii_sid=1')
  assert.equal(headers.get('user-agent'), 'UA')
  assert.equal(headers.get('referer'), 'https://bgm.tv/login')
  assert.equal(headers.get('sec-fetch-mode'), 'navigate')
  assert.equal(headers.get('authorization'), 'Bearer t')
  for (const name of ['origin', 'cf-connecting-ip', 'x-forwarded-for', 'x-bgm-pwa', 'x-fwd-cookie']) {
    assert.equal(headers.get(name), null, name)
  }
})

test('转发: 没有应用标记、域名不在白名单、地址不合法时拒绝', async () => {
  assert.equal((await request('/_proxy/https/bgm.tv/', { app: false })).status, 403)
  for (const host of ['example.com', 'evilbgm.tv', 'bgm.tv.evil.com', 'localhost', '169.254.169.254']) {
    assert.equal((await request(`/_proxy/https/${host}/`)).status, 403, host)
  }
  assert.equal((await request('/_proxy/ftp/bgm.tv/')).status, 400)
  assert.equal((await request('/_proxy/https/user:pass@bgm.tv/')).status, 400)
  assert.equal(calls.length, 0)
})

test('转发: 上游加密存放或点按后才请求的数据源在白名单内', async () => {
  for (const host of [
    'www.gcores.com',
    'image.gcores.com',
    'www.yimoe.cc',
    'db2.gamersky.com',
    'cf.bangrecs.net',
    'postman-echo.com'
  ]) {
    assert.equal((await request(`/_proxy/https/${host}/`)).status, 200, host)
  }
})

test('转发: EXTRA_HOSTS 追加白名单', async () => {
  const env = { EXTRA_HOSTS: 'dav.example.com, other.net' }
  assert.equal((await request('/_proxy/https/dav.example.com/', { env })).status, 200)
  assert.equal((await request('/_proxy/https/a.other.net/', { env })).status, 200)
  assert.equal((await request('/_proxy/https/example.com/', { env })).status, 403)
})

test('转发: 跟随跳转并合并途中的 cookie', async () => {
  responses = [
    () =>
      new Response(null, {
        status: 302,
        headers: [
          ['location', '/home'],
          ['set-cookie', 'chii_auth=A; path=/; expires=Fri, 01-Jan-2027 00:00:00 GMT'],
          ['set-cookie', 'chii_sid=2']
        ]
      }),
    () => new Response('home')
  ]
  const response = await request('/_proxy/https/bgm.tv/login', {
    method: 'POST',
    body: 'a=1',
    headers: { 'x-fwd-cookie': 'chii_sid=1; x=y', 'content-type': 'application/x-www-form-urlencoded' }
  })
  assert.equal(await response.text(), 'home')
  assert.equal(calls[1].method, 'GET')
  assert.equal(calls[1].body, undefined)
  assert.equal(calls[1].headers.get('cookie'), 'chii_sid=2; x=y; chii_auth=A')
  assert.equal(response.headers.get('x-fwd-final-url'), 'https://bgm.tv/home')
  assert.equal(response.headers.get('set-cookie'), null)
  const cookies = JSON.parse(decodeURIComponent(response.headers.get('x-fwd-set-cookie')))
  assert.equal(cookies.length, 2)
})

test('转发: 跨站跳转不携带凭据, 跳到白名单之外时停下', async () => {
  responses = [
    () => new Response(null, { status: 302, headers: { location: 'https://api.bgm.tv/x' } }),
    () => new Response(null, { status: 302, headers: { location: 'https://evil.com/?code=1' } })
  ]
  const response = await request('/_proxy/https/bgm.tv/', {
    headers: { 'x-fwd-cookie': 'chii_sid=1', authorization: 'Bearer t' }
  })
  assert.equal(calls.length, 2)
  assert.equal(calls[1].headers.get('cookie'), null)
  assert.equal(calls[1].headers.get('authorization'), null)
  assert.equal(response.headers.get('x-fwd-final-url'), 'https://evil.com/?code=1')
})

test('转发: x-no-redirect 把 3xx 转为 JSON', async () => {
  responses = [
    () => new Response(null, { status: 302, headers: { location: 'https://bgm.tv/dev/app?code=abc' } })
  ]
  const response = await request('/_proxy/https/bgm.tv/oauth/authorize', {
    headers: { 'x-no-redirect': 'true' }
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { location: 'https://bgm.tv/dev/app?code=abc' })
  assert.equal(calls[0].headers.get('x-no-redirect'), null)
})

test('转发: 响应不能作为本站页面执行', async () => {
  const response = await request('/_proxy/https/bgm.tv/')
  assert.match(response.headers.get('content-security-policy'), /sandbox/)
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(response.headers.get('cache-control'), 'no-store')
})

test('图片: 附带指定 Referer, 只返回图片', async () => {
  responses = [
    () => new Response('img', { headers: { 'Content-Type': 'image/png' } }),
    () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } })
  ]
  const path = '/_image/https/i.pixiv.re/a.png?x=1&__referer=https%3A%2F%2Fwww.pixiv.net%2F'
  const ok = await request(path, { app: false })
  assert.equal(ok.status, 200)
  assert.equal(calls[0].url, 'https://i.pixiv.re/a.png?x=1')
  assert.equal(calls[0].headers.get('referer'), 'https://www.pixiv.net/')
  assert.equal((await request(path, { app: false })).status, 415)
  const cross = await request(path, { app: false, headers: { 'sec-fetch-site': 'cross-site' } })
  assert.equal(cross.status, 403)
})

test('内嵌网页: 强制沙箱且不授予同源', async () => {
  responses = [
    () => new Response('<html><head></head></html>', { headers: { 'Content-Type': 'text/html' } })
  ]
  const response = await request('/_frame/https/bgm.tv/about', { app: false })
  const policy = response.headers.get('content-security-policy')
  assert.match(policy, /sandbox/)
  assert.doesNotMatch(policy, /allow-same-origin/)
  assert.match(await response.text(), /<base href="https:\/\/bgm\.tv\/about">/)
  const direct = await request('/_frame/https/bgm.tv/about', {
    app: false,
    headers: { 'sec-fetch-dest': 'document' }
  })
  assert.equal(direct.status, 403)
})

test('日历文件: 由参数生成, 转义特殊字符, 不访问上游且无需口令', async () => {
  const open = events =>
    request(`/_ics?e=${encodeURIComponent(JSON.stringify(events))}`, {
      app: false,
      env: { ACCESS_PASSWORD: 'secret' }
    })
  const start = '2026-12-25T12:30:00.000Z'
  const end = '2026-12-25T12:54:00.000Z'
  const response = await open([['标题, 第;1话\nBEGIN:VALARM', start, end, 'https://bgm.tv/ep/1']])
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'text/calendar; charset=utf-8')
  const lines = (await response.text()).split('\r\n')
  assert.ok(lines.includes('DTSTART:20261225T123000Z'))
  assert.ok(lines.includes('DTEND:20261225T125400Z'))
  assert.ok(lines.includes('SUMMARY:标题\\, 第\\;1话\\nBEGIN:VALARM'))
  assert.ok(!lines.includes('BEGIN:VALARM'))

  assert.equal((await open([['x', '2026-12-25\r\nX:1', end]])).status, 400)
  assert.equal((await open([])).status, 400)
  assert.equal((await request('/_ics?e=%7B', { app: false })).status, 400)
  assert.equal(calls.length, 0)
})

test('访问口令: 未通过时不转发, 通过后放行', async () => {
  const env = { ACCESS_PASSWORD: 'p@ss' }
  const denied = await request('/_proxy/https/bgm.tv/', { env })
  assert.equal(denied.status, 401)
  assert.equal(denied.headers.get('x-bgm-pwa-auth'), 'required')
  assert.equal(calls.length, 0)

  const login = password =>
    request('/_auth', { env, app: false, method: 'POST', body: new URLSearchParams({ password }) })
  assert.equal((await login('wrong')).status, 401)
  const passed = await login('p@ss')
  assert.equal(passed.status, 303)
  const cookie = passed.headers.get('set-cookie')
  assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/)
  assert.doesNotMatch(cookie, /p@ss/)

  const headers = { cookie: cookie.split(';')[0] }
  assert.equal((await request('/_proxy/https/bgm.tv/', { env, headers })).status, 200)

  // 返回来源页面, 不接受站外地址
  const locationOf = async to =>
    (
      await request(`/_auth?to=${encodeURIComponent(to)}`, {
        env,
        app: false,
        method: 'POST',
        body: new URLSearchParams({ password: 'p@ss' })
      })
    ).headers.get('location')
  assert.equal(passed.headers.get('location'), '/')
  assert.equal(await locationOf('/next/'), '/next/')
  for (const to of ['//evil.example/', 'https://evil.example/', '/\\evil.example/', '/next']) {
    assert.equal(await locationOf(to), '/')
  }
})
