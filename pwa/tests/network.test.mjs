/**
 * 浏览器端网络层单测 (纯函数部分): node --test tests/network.test.mjs
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import './server.mjs'

const { parseSetCookie, toProxyHeader, toProxyUrl } = await import('../runtime/network.js')
const { default: fetchPolyfill } = await import('../overrides/src/utils/thirdParty/fetch-polyfill.js')
const { fetchForFrame } = await import('../runtime/frame-bridge.js')
const base = new URL('https://pwa.example.com/')

test('toProxyUrl: 只改写跨域的 http(s) 地址', () => {
  const to = url => toProxyUrl(url, undefined, base)
  assert.equal(to('https://bgm.tv/a?b=c'), '/_proxy/https/bgm.tv/a?b=c')
  assert.equal(to('http://host.com:81/x'), '/_proxy/http/host.com:81/x')
  assert.equal(to('//lain.bgm.tv/x.jpg'), '/_proxy/https/lain.bgm.tv/x.jpg')
  assert.equal(to('/assets/a.png'), null)
  assert.equal(to('https://pwa.example.com/x'), null)
  assert.equal(to('data:image/gif;base64,AA'), null)
  assert.equal(to('blob:https://pwa.example.com/1'), null)
})

test('toProxyHeader: 改名、丢弃与编码', () => {
  assert.deepEqual(toProxyHeader('Cookie', 'a=1'), ['x-fwd-cookie', 'a=1'])
  assert.deepEqual(toProxyHeader('User-Agent', 'UA'), ['x-fwd-user-agent', 'UA'])
  assert.deepEqual(toProxyHeader('Accept', '*/*'), ['Accept', '*/*'])
  assert.deepEqual(toProxyHeader('X-Name', '中\r\n文'), ['X-Name', '%E4%B8%AD %E6%96%87'])
  assert.equal(toProxyHeader('Host', 'bgm.tv'), null)
  assert.equal(toProxyHeader('Accept', undefined), null)
})

test('parseSetCookie: 还原多条 cookie, 异常值返回空', () => {
  const list = ['a=1; expires=Fri, 01-Jan-2027 00:00:00 GMT', 'b=2']
  assert.deepEqual(parseSetCookie(encodeURIComponent(JSON.stringify(list))), list)
  assert.deepEqual(parseSetCookie('%'), [])
  assert.deepEqual(parseSetCookie(null), [])
})

test('fetchForFrame: 内嵌网页只能读取自身域名', async t => {
  const native = globalThis.fetch
  t.after(() => (globalThis.fetch = native))
  const urls = []
  globalThis.fetch = async url => {
    urls.push(url)
    return new Response('{}', { headers: { 'Content-Type': 'application/json' } })
  }
  const frame = 'https://www.yuque.com/a/b'
  const ok = await fetchForFrame('https://www.yuque.com/api/docs/b', frame)
  assert.deepEqual(ok, { status: 200, type: 'application/json', body: '{}' })
  for (const url of ['https://bgm.tv/settings', 'file:///etc/passwd', 'https://yuque.com.evil.com/']) {
    assert.ok((await fetchForFrame(url, frame)).error, url)
  }
  assert.equal(urls.length, 1)
})

test('fetchPolyfill: 保留 Cookie / Referer 与响应的 set-cookie', async t => {
  const native = globalThis.XMLHttpRequest
  t.after(() => (globalThis.XMLHttpRequest = native))
  const sent = { headers: {} }
  globalThis.XMLHttpRequest = class {
    open(method, url) {
      Object.assign(sent, { method, url })
    }
    setRequestHeader(name, value) {
      sent.headers[name] = value
    }
    getAllResponseHeaders() {
      return 'content-type: text/html\r\nset-cookie: a=1; path=/\r\n'
    }
    send(body) {
      Object.assign(sent, { body, timeout: this.timeout })
      Object.assign(this, { status: 200, statusText: 'OK', responseText: '内容', responseURL: 'https://bgm.tv/b' })
      this.onload()
    }
  }

  const headers = { Cookie: 'chii_auth=1', Referer: 'https://bgm.tv', 'User-Agent': undefined }
  const response = await fetchPolyfill('https://bgm.tv/a', { method: 'POST', headers, body: 'x=1', timeout: 8000 })
  assert.deepEqual(sent, {
    method: 'POST',
    url: 'https://bgm.tv/a',
    headers: { Cookie: 'chii_auth=1', Referer: 'https://bgm.tv' },
    body: 'x=1',
    timeout: 8000
  })
  assert.equal(response.url, 'https://bgm.tv/b')
  assert.equal(response.headers.map['set-cookie'], 'a=1; path=/')
  assert.equal(response.headers.get('content-type'), 'text/html')
  assert.equal(await response.text(), '内容')
})
