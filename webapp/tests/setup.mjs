/** 测试环境: 以 iPhone 视口打开构建产物, 上游接口由 upstream.mjs 模拟, 不访问外网 */
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createUpstream } from './upstream.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const output = path.join(root, 'tests/output')
mkdirSync(output, { recursive: true })

process.env.DIST_DIR = path.join(root, 'dist')

const { startServer } = await import('../../pwa/tests/server.mjs')
const playwright = createRequire(new URL('../../pwa/package.json', import.meta.url))('playwright')
export const browserName = process.env.BROWSER || 'chromium'

export const WIDTH = 402
export const HEIGHT = 812
export const HOME_INDICATOR = 34

const upstream = createUpstream()
export const { state } = upstream
globalThis.fetch = upstream.fetch

const { server, url } = await startServer()
export { url }
const browser = await playwright[browserName].launch()
export const context = await browser.newContext({
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
  colorScheme: 'dark'
})

// Service Worker 生效后 WebKit 的请求不经过 context.route, 因此由本地服务器模拟 api.bgm.tv
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': '*'
}
const api = createServer(async (request, response) => {
  if (request.method === 'OPTIONS') return response.writeHead(204, CORS).end()
  // 不作响应, 由页面自行超时
  if (state.isStalled) return
  let body = ''
  for await (const chunk of request) body += chunk
  const { status = 200, json } = upstream.api({
    method: request.method,
    url: new URL(request.url, 'https://api.bgm.tv'),
    headers: request.headers,
    body
  })
  response.writeHead(status, { ...CORS, 'Content-Type': 'application/json' })
  response.end(json && JSON.stringify(json))
})
await new Promise(resolve => api.listen(0, '127.0.0.1', resolve))
await context.addInitScript(origin => {
  const { fetch } = window
  window.fetch = (input, init) =>
    fetch(
      typeof input === 'string'
        ? input.replace(/^https:\/\/api\.(bgm\.tv|mymemory\.translated\.net)/, origin)
        : input,
      init
    )
}, `http://localhost:${api.address().port}`)
await context.route(/^https:/, route => route.abort())

export const page = await context.newPage()
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', error => errors.push(error.stack || error.message))

if (browserName === 'chromium') {
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { bottom: HOME_INDICATOR, bottomMax: HOME_INDICATOR }
  })
}

export const scene = () => page.locator('.scene:not([data-covered])').last()
export const visible = selector => scene().locator(selector).filter({ visible: true })
export const button = name =>
  scene().getByRole('button', { name, exact: true }).filter({ visible: true }).first()
export const overlay = page.locator('.overlay')
export const settled = () => page.waitForTimeout(500)
export const back = async () => {
  await scene().getByRole('button', { name: '返回' }).tap()
  await settled()
}
export const selectTab = async name => {
  await page.locator('.tab-item').filter({ hasText: name }).tap()
  await settled()
}
export const progress = () =>
  visible('.card')
    .filter({ hasText: '在看动画' })
    .first()
    .locator('.card-progress')
    .innerText()
    .then(text => text.replace(/\s/g, ''))

export async function fillLogin(captcha) {
  const input = visible('input')
  await input.nth(0).fill('a@example.com')
  await input.nth(1).fill('password')
  await input.nth(2).fill(captcha)
  await visible('.button-main').tap()
}
export async function login(captcha) {
  await button('登录').tap()
  await fillLogin(captcha)
  await visible('.card').first().waitFor()
}

/** 从「全部功能」进入 */
export const openPage = async name => {
  await selectTab('发现')
  await visible('.discovery-menu button').filter({ hasText: '全部' }).tap()
  await settled()
  await visible('.discovery-menu button').filter({ hasText: name }).first().tap()
  await settled()
}
export const closePage = async () => {
  await back()
  await back()
}
export const openSettings = () => openPage('设置')
export const toggle = label => scene().getByRole('switch', { name: label, exact: true })
export const isOn = async label => (await toggle(label).getAttribute('aria-checked')) === 'true'
export const choose = label => scene().getByText(label, { exact: true }).first().tap()
const suite = path.basename(process.argv[1], '.mjs')
let failed = 0
let count = 0
export async function step(name, run) {
  const start = Date.now()
  count++
  try {
    await run()
    assert.deepEqual(errors.splice(0), [], '页面有未处理的异常')
    console.log(`✔ ${name} (${Date.now() - start}ms)`)
  } catch (error) {
    failed++
    console.log(`✘ ${name}\n${error.stack}`)
    await page
      .screenshot({ path: path.join(output, `${suite}-${browserName}-${count}.png`) })
      .catch(() => {})
    state.isWriteFailing = false
    state.isStalled = false
    // 后面的用例从首页开始, 该地址不加载应用
    await page.goto(`${url}/_ics`)
    await page.evaluate(() => localStorage.removeItem('bgm:navigation'))
    await page.goto(url)
  }
}

export async function finish() {
  await browser.close()
  api.closeAllConnections()
  api.close()
  server.closeAllConnections()
  server.close()
  console.log(failed ? `${failed} 项未通过` : '全部通过')
  process.exit(failed ? 1 : 0)
}
