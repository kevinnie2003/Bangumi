/**
 * 冒烟测试: 以 iPhone 视口打开 dist/, 上游接口全部由本地模拟, 不访问外网
 *
 * node tests/smoke.mjs            Chromium
 * BROWSER=webkit node tests/smoke.mjs
 */
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { startServer } from './server.mjs'

const playwright = createRequire(import.meta.url)('playwright')
const browserName = process.env.BROWSER || 'chromium'
const OUTPUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'output')
mkdirSync(OUTPUT_DIR, { recursive: true })

const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64')
const HOST = 'https://bgm.tv'
const requests = []

const html = (body, headers = []) =>
  new Response(`<!DOCTYPE html><html><head></head><body>${body}</body></html>`, {
    headers: [['Content-Type', 'text/html; charset=utf-8'], ...headers]
  })
const json = (data, status = 200) => Response.json(data, { status })
const formhash = value => `<form><input type="hidden" name="formhash" value="${value}"></form>`

/** 收藏列表页: 与 bgm.tv 一致, 带筛选参数时必须登录 */
const collections = (headers, name) =>
  /chii_auth=AUTH/.test(headers.get('cookie') || '')
    ? html(`<ul id="browserItemList" class="browserFull"><li id="item_1" class="item">
        <h3><a href="/subject/1" class="l">${name}</a></h3></li></ul><div id="columnSubjectBrowserB"></div>`)
    : html(
        '<div id="colunmNotice">抱歉，当前操作需要您 <a href="/login">登录</a> 后才能继续进行</div>'
      )

/** 模拟的上游: 实现密码登录与授权所需的接口, 其余返回空内容 */
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input)
  const headers = new Headers(init.headers)
  const method = init.method || 'GET'
  const body = init.body ? new TextDecoder().decode(init.body) : ''
  requests.push({ method, url, headers, body: new URLSearchParams(body) })

  if (url.origin === HOST) {
    switch (`${method} ${url.pathname}`) {
      case 'GET /settings':
        return html('', [
          ['Set-Cookie', 'chii_sid=S1; expires=Fri, 01-Jan-2027 00:00:00 GMT; path=/']
        ])
      case 'GET /login':
        return html(formhash('LOGIN'), [['Set-Cookie', 'chii_sec_id=SEC; path=/']])
      case 'GET /signup/captcha':
        return new Response(GIF, { headers: { 'Content-Type': 'image/gif' } })
      case 'POST /FollowTheRabbit':
        return new Response(null, {
          status: 302,
          headers: [
            ['Location', `${HOST}/`],
            ['Set-Cookie', 'chii_auth=AUTH; path=/; HttpOnly']
          ]
        })
      case 'GET /oauth/authorize':
        return html(formhash('OAUTH'))
      case 'POST /oauth/authorize':
        return new Response(null, {
          status: 302,
          headers: { Location: `${HOST}/dev/app?code=CODE` }
        })
      case 'POST /oauth/access_token':
        return json({
          access_token: 'TOKEN',
          refresh_token: 'REFRESH',
          expires_in: 604800,
          token_type: 'Bearer',
          scope: null,
          user_id: 1
        })
      case 'GET /anime/list/1/do':
        return new Response(null, {
          status: 302,
          headers: { Location: `${HOST}/anime/list/smoke/do` }
        })
      case 'GET /anime/list/smoke/do':
        return collections(headers, '冒烟在看条目')
      case 'GET /anime/list/smoke/collect':
        return collections(headers, '冒烟看过条目')
      case 'GET /game/list/smoke/do':
        return collections(headers, '冒烟在玩游戏')
      default:
        return html('')
    }
  }
  if (url.host === 'api.bgm.tv' && url.pathname === '/user/1') {
    // 用户信息晚于收藏统计返回, 列表会先以数字 ID 请求
    await new Promise(resolve => setTimeout(resolve, 400))
    return json({
      id: 1,
      username: 'smoke',
      nickname: '冒烟测试',
      avatar: {},
      sign: '',
      usergroup: 10
    })
  }
  if (url.host === 'api.bgm.tv' && url.pathname === '/subject/2') {
    return json({
      id: 2,
      type: 2,
      name: '冒烟动画',
      name_cn: '冒烟动画',
      eps_count: 12,
      eps: Array.from({ length: 12 }, (_, index) => ({
        id: 100 + index,
        type: 0,
        sort: index + 1,
        name: `EP${index + 1}`,
        status: 'Air',
        airdate: '2020-01-01'
      }))
    })
  }
  // 剧照的云端缓存, 写入时间已超过 7 天
  if (url.pathname === '/v1/get/douban_2') {
    return new Response(readFileSync(new URL('./fixtures/expired-thumbs.txt', import.meta.url)))
  }
  if (url.host === 'api.bgm.tv' && url.pathname === '/collection/2') {
    return json({ status: { id: 3, type: 'do', name: '在看' }, rating: 0, comment: '', tag: [] })
  }
  if (url.host === 'tinygrail.com' && url.pathname.startsWith('/api/chara/user/item/')) {
    return json({ State: 0, Value: { Items: [{ Id: 1, Name: '虚空道标', Icon: '', Amount: 1 }] } })
  }
  if (url.host === 'tinygrail.com' && url.pathname.startsWith('/api/chara/msrc/')) {
    return json({
      State: 0,
      Value: Array.from({ length: 60 }, (_, index) => ({
        Id: index + 1,
        CharacterId: index + 1,
        Name: `冒烟人物${index + 1}`,
        Rank: index + 1,
        Level: 1,
        Current: 10
      }))
    })
  }
  if (url.host === 'tinygrail.com' && url.pathname.startsWith('/api/chara/charts/')) {
    const start = Date.parse(decodeURIComponent(url.pathname.split('/').pop()))
    const trade = {
      Time: '2020-08-02T23:10:00',
      Begin: 21,
      End: 23,
      Low: 21,
      High: 25,
      Amount: 7,
      Price: 161
    }
    return json({ State: 0, Value: Date.parse(trade.Time) >= start ? [trade] : [] })
  }
  if (url.host === 'tinygrail.com') return json({ State: 1 })
  if (url.host === 'api.bgm.tv' && url.pathname === '/collection/1') {
    return json({
      status: { id: 2, type: 'collect', name: '看过' },
      rating: 8,
      comment: '冒烟评语'.repeat(60),
      tag: []
    })
  }
  return json({}, 404)
}

const { server, url } = await startServer()
const browser = await playwright[browserName].launch()
const context = await browser.newContext({
  ...playwright.devices['iPhone 14 Pro'],
  defaultBrowserType: undefined,
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai'
})
await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
// iOS 软键盘规则: 只有手势回调内的 focus() 会弹出键盘, 已弹出时可在输入框之间切换
await context.addInitScript(() => {
  const isField = element => /^(INPUT|TEXTAREA)$/.test(element?.tagName)
  const { focus } = HTMLElement.prototype
  window.__keyboard = false
  HTMLElement.prototype.focus = function (...args) {
    if (isField(this)) {
      window.__keyboard =
        /^(touch|pointer|mouse|click)/.test(window.event?.type || '') ||
        (window.__keyboard && isField(document.activeElement))
    }
    return focus.apply(this, args)
  }
})
// iOS 新窗口规则: 只放行点按事件内的 window.open
await context.addInitScript(() => {
  window.__opened = []
  window.open = target => {
    const allowed =
      !!window.event?.isTrusted && /^(pointerup|touchend|click)$/.test(window.event.type)
    window.__opened.push([allowed, String(target)])
    return allowed ? {} : null
  }
})
// 只允许访问本地服务器
await context.route(
  address => !address.href.startsWith(url),
  route => route.abort()
)

let page = await context.newPage()
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', error => errors.push(error.stack || error.message))

const step = async (name, run) => {
  const start = Date.now()
  try {
    await run()
    console.log(`✔ ${name} (${Date.now() - start}ms)`)
  } catch (error) {
    await page.screenshot({ path: path.join(OUTPUT_DIR, 'failure.png') }).catch(() => {})
    const recent = requests.slice(-12).map(item => `${item.method} ${item.url.href}`)
    console.error(
      `✘ ${name}\n${error.stack}\n页面异常:\n${
        errors.slice(0, 5).join('\n') || '无'
      }\n最近请求:\n${recent.join('\n')}`
    )
    process.exit(1)
  }
}
const find = (method, pathname) =>
  requests.find(item => item.method === method && item.url.pathname === pathname)
const shot = name => page.screenshot({ path: path.join(OUTPUT_DIR, `${browserName}-${name}.png`) })

const TABS = ['发现', '时间胶囊', '进度', '超展开', '时光机']
const tapTab = name => {
  const { width, height } = page.viewportSize()
  return page.touchscreen.tap((width / TABS.length) * (TABS.indexOf(name) + 0.5), height - 28)
}

/** 当前最上层页面中可见的文字 */
const visible = text =>
  page
    .locator('[data-scene]')
    .last()
    .getByText(text, { exact: true })
    .filter({ visible: true })
    .first()

/** 直接操作导航, 用于构造点按无法稳定复现的时序 */
const navigate = (method, ...args) =>
  page.evaluate(
    ([method, args]) => {
      if (!window.__navigation) {
        const scene = document.querySelector('[data-scene]')
        const stack = [scene[Object.keys(scene).find(key => key.startsWith('__reactFiber'))]]
        while (stack.length && !window.__navigation) {
          const fiber = stack.pop()
          const { navigation } = fiber.memoizedProps || {}
          if (navigation?.push) window.__navigation = navigation
          if (fiber.sibling) stack.push(fiber.sibling)
          if (fiber.child) stack.push(fiber.child)
        }
      }
      window.__navigation[method](...args)
    },
    [method, args]
  )

/** 等待键盘弹出且焦点位于输入框 */
const waitForKeyboard = placeholder =>
  page.waitForFunction(
    placeholder => window.__keyboard && document.activeElement?.placeholder === placeholder,
    placeholder
  )

const center = async locator => {
  const { x, y, width, height } = await locator.boundingBox()
  return [x + width / 2, y + height / 2]
}

await step('启动并移除启动图', async () => {
  await page.goto(url)
  await page.waitForSelector('#splash', { state: 'detached' })
  await page.waitForSelector('[data-scene]')
  await shot('home')
})

await step('底部五个标签页可切换', async () => {
  for (const name of TABS) {
    await tapTab(name)
    await page.waitForFunction(
      label =>
        [...document.querySelectorAll('*')].some(
          node =>
            !node.children.length &&
            node.textContent.trim() === label &&
            node.getBoundingClientRect().top > innerHeight - 90
        ),
      name
    )
  }
})

await step('图标与文字字体均可加载', async () => {
  const fonts = await page.evaluate(() =>
    Promise.all(
      [...document.fonts].map(font =>
        font.load().then(
          () => ({ family: font.family, ok: true }),
          () => ({ family: font.family, ok: false })
        )
      )
    )
  )
  assert.ok(fonts.length >= 5, `只注册了 ${fonts.length} 个字体`)
  assert.deepEqual(
    fonts.filter(font => !font.ok),
    []
  )
})

await step('登录: 取得表单码与验证码图片', async () => {
  await visible('重新登录').tap()
  await visible('账号登录').tap()
  await page.waitForSelector(
    'img[src^="data:image/gif;base64,R0lGOD"], [style*="data:image/gif;base64,R0lGOD"]',
    {
      state: 'attached'
    }
  )
  await shot('login')
  const login = find('GET', '/login')
  assert.match(login.headers.get('cookie'), /chii_sid=S1/)
  assert.match(login.headers.get('user-agent'), /Mozilla/)
  assert.equal(login.headers.get('sec-fetch-mode'), 'navigate')
})

await step('登录: 提交、授权并换取 token', async () => {
  await page.getByPlaceholder('Email').fill('smoke@example.com')
  await page.getByPlaceholder('密码').fill('password')
  await page.getByPlaceholder('验证码').fill('abcde')
  await visible('登录').tap()
  await page.waitForSelector('[data-scene="LoginV2"]', { state: 'detached', timeout: 15000 })

  const submit = find('POST', '/FollowTheRabbit')
  assert.equal(submit.body.get('formhash'), 'LOGIN')
  assert.equal(submit.body.get('captcha_challenge_field'), 'abcde')
  assert.match(submit.headers.get('cookie'), /chii_sid=S1/)
  assert.match(submit.headers.get('cookie'), /chii_sec_id=SEC/)
  assert.equal(submit.headers.get('origin'), HOST)
  assert.equal(submit.headers.get('referer'), `${HOST}/login`)

  assert.match(find('GET', '/oauth/authorize').headers.get('cookie'), /chii_auth=AUTH/)
  assert.equal(find('POST', '/oauth/authorize').body.get('formhash'), 'OAUTH')
  assert.equal(find('POST', '/oauth/access_token').body.get('code'), 'CODE')
})

await step('登录后时光机直接显示收藏列表, 且可切换状态', async () => {
  await visible('冒烟在看条目').waitFor()
  // 标签文字有常态与选中态两层, 按坐标点击
  const { x, y, width, height } = await visible('看过').boundingBox()
  await page.touchscreen.tap(x + width / 2, y + height / 2)
  await visible('冒烟看过条目').waitFor()
  await shot('collections')
})

await step('时光机从头图与标签栏上方都能滚动列表, 切换标签后保留位置', async () => {
  /** 指定位置下方的纵向滚动容器的滚动距离, 不在滚动容器内时为 null */
  const scrollAt = (x, y, top) =>
    page.evaluate(
      ([x, y, top]) => {
        let node = document.elementFromPoint(x, y)
        while (node && !/auto|scroll/.test(getComputedStyle(node).overflowY)) {
          node = node.parentElement
        }
        if (node && top !== undefined) node.scrollTop = top
        return node ? node.scrollTop : null
      },
      [x, y, top]
    )
  const { width, height } = page.viewportSize()
  assert.equal(await scrollAt(40, 180), 0, '头图空白处的手势应交给列表')

  const bar = await page.evaluate(
    () => document.querySelector('[data-tab-bar] > * > *').getBoundingClientRect().top - innerHeight
  )
  const inList = [width / 2, height + bar - 8]
  assert.equal(await scrollAt(...inList), 0, '标签栏上方不应有遮挡')

  await scrollAt(...inList, 100)
  await page.waitForTimeout(300)
  await page.touchscreen.tap(width * 0.3, height + bar + 25)
  await page.waitForTimeout(700)
  await page.touchscreen.tap(width * 0.9, height + bar + 25)
  await page.waitForTimeout(700)
  assert.equal(await scrollAt(...inList), 100, '切换标签后滚动位置应保留')
  await scrollAt(...inList, 0)
  await page.waitForTimeout(300)
})

await step('时光机可通过菜单切换到游戏, 点击菜单外部只关闭菜单', async () => {
  /** 菜单选项, 与列表中的同名文字以可见层级区分 */
  const option = text => page.getByText(text, { exact: true }).filter({ visible: true }).last()

  // 类型按钮位于「想看」左侧
  const [wishX, wishY] = await center(visible('想看'))
  const openMenu = async () => {
    await page.touchscreen.tap(wishX / 2, wishY)
    await option('三次元').waitFor()
    // 等待弹出动画结束
    await page.waitForTimeout(600)
  }

  await openMenu()
  const { width, height } = page.viewportSize()
  await page.touchscreen.tap(width - 60, height - 160)
  await option('三次元').waitFor({ state: 'detached' })
  await page.waitForTimeout(400)
  await visible('冒烟看过条目').waitFor()

  await openMenu()
  await page.touchscreen.tap(...(await center(option('游戏'))))
  await page.waitForTimeout(600)
  const [x, y] = await center(visible('在玩'))
  await page.touchscreen.tap(x, y)
  await visible('冒烟在玩游戏').waitFor()
  await shot('menu-game')
})

await step('条目页各区块只渲染一次, 评语按行数截断', async () => {
  await page.touchscreen.tap(...(await center(visible('冒烟在玩游戏'))))
  await page.waitForSelector('[data-scene="Subject"]')
  await page
    .getByText(/^(冒烟评语)+$/)
    .filter({ visible: true })
    .first()
    .waitFor()
  await page.waitForTimeout(1000)
  await shot('subject')

  const { titles, duplicated, leaked } = await page.evaluate(() => {
    const scene = document.querySelector('[data-scene="Subject"]')
    const elements = [...scene.querySelectorAll('*')]
    const titles = elements.filter(
      e => !e.children.length && e.textContent.trim() === '收藏'
    ).length

    // 同级重复的 React key 会使区块残留或重复
    const duplicated = []
    const stack = [scene[Object.keys(scene).find(key => key.startsWith('__reactFiber'))]]
    while (stack.length) {
      const keys = new Set()
      for (let child = stack.pop().child; child; child = child.sibling) {
        if (child.key !== null && keys.has(child.key)) duplicated.push(child.key)
        keys.add(child.key)
        stack.push(child)
      }
    }

    const leaked = elements.filter(element => {
      const { webkitLineClamp, paddingBottom } = getComputedStyle(element)
      return webkitLineClamp !== 'none' && parseFloat(paddingBottom) > 0
    }).length
    return { titles, duplicated, leaked }
  })
  assert.equal(titles, 1, '收藏区块重复')
  assert.deepEqual(duplicated, [])
  assert.equal(leaked, 0, '截断的文字露出下一行')

  // 页面左上角的返回按钮
  await page.touchscreen.tap(22, 42)
  await page.waitForSelector('[data-scene="Subject"]', { state: 'detached' })
})

await step('延迟打开的网页被拦截时, 由用户确认后打开', async () => {
  await navigate('push', 'Subject', { subjectId: '2' })
  const title = visible('章节')
  await title.waitFor()
  await page.waitForTimeout(1500)

  // 在线源头按钮位于标题右侧
  const [, y] = await center(title)
  await page.touchscreen.tap(page.viewportSize().width - 100, y)
  const option = page.getByText('AGE动漫', { exact: true }).filter({ visible: true }).last()
  await option.waitFor()
  await page.waitForTimeout(600)
  await page.touchscreen.tap(...(await center(option)))

  const dialog = page.locator('.bgm-alert')
  await dialog.getByText('打开网页', { exact: true }).waitFor()
  await dialog.getByText('打开', { exact: true }).tap()
  await dialog.waitFor({ state: 'detached' })
  const opened = await page.evaluate(() => window.__opened.map(([allowed]) => allowed))
  assert.deepEqual(opened, [false, true])

  await navigate('goBack')
  await page.waitForSelector('[data-scene="Subject"]', { state: 'detached' })
})

await step('剧照缓存过期且无法重新抓取时, 仍展示缓存', async () => {
  await navigate('push', 'Subject', { subjectId: '2' })
  await page
    .locator('[data-scene="Subject"]')
    .getByText('预览', { exact: true })
    .first()
    .waitFor({ state: 'attached' })

  await navigate('goBack')
  await page.waitForSelector('[data-scene="Subject"]', { state: 'detached' })
})

await step('返回动画未结束时打开其他页面', async () => {
  for (const gap of [0, 200, 380]) {
    await navigate('push', 'VIB', {})
    await page.waitForSelector('[data-scene="VIB"]')
    await page.waitForTimeout(700)
    await navigate('goBack')
    await page.waitForTimeout(gap)
    await navigate('push', 'Versions', {})
    await page.waitForTimeout(700)
    assert.deepEqual(
      await page.evaluate(() =>
        [...document.querySelectorAll('[data-scene]')].map(scene => scene.dataset.scene)
      ),
      ['HomeTab', 'Versions']
    )
    await navigate('goBack')
    await page.waitForSelector('[data-scene="Versions"]', { state: 'detached' })
  }
})

await step('点按搜索入口与回复栏后弹出键盘', async () => {
  const { width, height } = page.viewportSize()
  await tapTab('进度')
  await page.waitForTimeout(1000)
  await page.touchscreen.tap(width - 26, 42)
  await page.waitForSelector('[data-scene="Search"]')
  await page.waitForFunction(
    () => window.__keyboard && document.activeElement?.closest('[data-scene="Search"]')
  )
  await shot('search')
  await navigate('goBack')
  await page.waitForSelector('[data-scene="Search"]', { state: 'detached' })

  await navigate('push', 'Say', {})
  await page.waitForSelector('[data-scene="Say"]')
  await page.waitForTimeout(1000)
  await page.touchscreen.tap(width / 2, height - 60)
  await waitForKeyboard('新吐槽')
  await page.keyboard.type('hello', { delay: 60 })
  assert.deepEqual(
    await page.evaluate(() => {
      const { value, selectionStart } = document.activeElement
      return [value, selectionStart]
    }),
    ['hello', 5],
    '输入内容或光标位置错误'
  )
  await shot('keyboard')
  await navigate('goBack')
  await page.waitForSelector('[data-scene="Say"]', { state: 'detached' })
  await tapTab('时光机')
})

await step('进度输入框可点按, 自动滚动时不收起键盘, 且可提交', async () => {
  await navigate('push', 'Subject', { subjectId: '2' })
  const input = page.locator('[data-scene="Subject"] input[placeholder="0"]')
  await input.waitFor()
  await page.waitForTimeout(1000)
  await input.evaluate(element => element.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(500)
  await page.touchscreen.tap(...(await center(input)))
  await waitForKeyboard('0')
  await input.evaluate(element => element.scrollIntoView({ block: 'end' }))
  await page.waitForTimeout(500)
  await waitForKeyboard('0')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('12', { delay: 60 })
  await shot('progress')

  requests.length = 0
  await page.touchscreen.tap(...(await center(visible('更新'))))
  await page.waitForTimeout(1000)
  const { body } = find('POST', '/subject/set/watched/2') || {}
  assert.equal(body?.get('watchedeps'), '12', '未提交进度')
  await navigate('goBack')
  await page.waitForSelector('[data-scene="Subject"]', { state: 'detached' })
})

await step('弹窗内并排的长列表在各自列内滚动, 不遮挡标题与按钮', async () => {
  await navigate('push', 'TinygrailItems', {})
  await visible('虚空道标').tap()
  const item = page.getByText(/冒烟人物1$/).first()
  await item.waitFor({ state: 'attached' })
  await page.waitForTimeout(500)
  await shot('modal-lists')
  const { height } = page.viewportSize()
  const input = await page.getByPlaceholder('目标').boundingBox()
  const submit = await page.getByText('提交', { exact: true }).boundingBox()
  assert.ok(input.y > 0 && submit.y + submit.height < height, '列表撑出弹窗')
  const list = await item.evaluate(element => {
    let node = element
    while (node && !/auto|scroll/.test(getComputedStyle(node).overflowY)) node = node.parentElement
    const { top, bottom } = node.getBoundingClientRect()
    return { top, bottom, scrollable: node.scrollHeight > node.clientHeight }
  })
  assert.ok(list.scrollable, '列表不可滚动')
  assert.ok(list.top >= input.y + input.height && list.bottom <= submit.y, '列表遮挡搜索框或按钮')
  await navigate('goBack')
  await page.waitForSelector('[data-scene="TinygrailItems"]', { state: 'detached' })
})

await step('横向排列的过长文字不超出所在的行', async () => {
  const width = await page.evaluate(() => {
    const row = document.createElement('div')
    row.className = 'css-g5y9jx r-18u37iz'
    row.style.width = '200px'
    row.innerHTML = '<div class="css-g5y9jx"><div class="css-146c3p1"></div></div>'
    const [text] = row.firstElementChild.children
    text.textContent = '冒烟'.repeat(60)
    text.style.whiteSpace = 'nowrap'
    text.style.overflow = 'hidden'
    document.body.append(row)
    const { width } = text.getBoundingClientRect()
    row.remove()
    return width
  })
  assert.equal(width, 200)
})

await step('小圣杯首页滚动范围不超出内容, svg 不被背景盖住', async () => {
  await navigate('push', 'Tinygrail', {})
  await page.locator('[data-scene=Tinygrail]').getByText('ICO 榜单').waitFor()
  const result = await page.evaluate(() => {
    const scene = document.querySelector('[data-scene=Tinygrail]')
    const scroller = [...scene.querySelectorAll('*')].find(
      item => getComputedStyle(item).overflowY === 'auto' && item.clientHeight > 300
    )
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    scene.append(svg)
    const { position } = getComputedStyle(svg)
    svg.remove()
    return {
      extra:
        scroller.scrollHeight -
        Math.max(scroller.clientHeight, scroller.firstElementChild.offsetHeight),
      position
    }
  })
  assert.deepEqual(result, { extra: 0, position: 'relative' })
  await navigate('goBack')
  await page.locator('[data-scene=Tinygrail]').waitFor({ state: 'detached' })
})

await step('当天没有成交时 K 线展示历史数据', async () => {
  await page.route('https://unpkg.com/**', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: 'window.echarts = { init: () => ({ setOption() {}, on() {}, resize() {} }) }'
    })
  )
  await navigate('push', 'TinygrailTrade', { monoId: 'character/1' })
  const frame = page.locator('[data-scene=TinygrailTrade] iframe')
  await frame.waitFor({ state: 'attached' })
  assert.match(await frame.getAttribute('srcdoc'), /\[\["08-02 00:00",0,23,0,25,0\]\]/)
  await navigate('goBack')
  await page.locator('[data-scene=TinygrailTrade]').waitFor({ state: 'detached' })
})

await step('长按弹出面板后松手, 不会点中面板内容', async () => {
  const clicks = await page.evaluate(() => {
    const scene = [...document.querySelectorAll('[data-scene]')].pop()
    const panel = document.createElement('div')
    let count = 0
    panel.addEventListener('click', () => (count += 1))
    const down = target => target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    const click = () => {
      count = 0
      panel.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
      return count
    }
    down(scene.firstElementChild)
    document.body.append(panel)
    const release = click()
    down(panel)
    const tap = click()
    panel.remove()
    return { release, tap }
  })
  assert.deepEqual(clicks, { release: 0, tap: 1 })
})

await step('登录后的请求携带 token 与 cookie, 且重启后保持登录', async () => {
  const authorized = () =>
    requests.some(
      item => item.url.host === 'api.bgm.tv' && /TOKEN/.test(item.headers.get('authorization'))
    )
  await page.waitForTimeout(1500)
  assert.ok(authorized(), '接口请求未携带 token')
  await shot('logged-in')

  requests.length = 0
  await page.reload()
  await page.waitForSelector('#splash', { state: 'detached' })
  await page.waitForTimeout(1500)
  await tapTab('超展开')
  await page.waitForTimeout(2000)
  assert.ok(authorized(), '重启后丢失登录状态')
  assert.ok(
    requests.some(item => /chii_auth=AUTH/.test(item.headers.get('cookie') || '')),
    '重启后丢失 cookie'
  )
  await tapTab('时光机')
  await visible('冒烟在玩游戏').waitFor()
})

await step('页面代码未下载完时可返回, 下载失败时提示重试', async () => {
  // 停用 Service Worker, 使分包请求可被延迟与中断
  const context = await browser.newContext({
    ...playwright.devices['iPhone 14 Pro'],
    defaultBrowserType: undefined,
    serviceWorkers: 'block'
  })
  const mainPage = page
  page = await context.newPage()
  try {
    await page.goto(url)
    await page.waitForSelector('[data-scene]')
    await page.waitForSelector('#splash', { state: 'detached' })

    const pending = []
    let failed = false
    await page.route(/_expo\/static\/js/, route => (failed ? route.abort() : pending.push(route)))
    await navigate('push', 'Rank', {})
    await page.waitForSelector('[data-scene="Rank"] .pwa-scene-loading')
    await page.waitForTimeout(600)
    await page.getByRole('button', { name: '返回' }).tap()
    await page.waitForSelector('[data-scene="Rank"]', { state: 'detached' })

    await navigate('push', 'Rank', {})
    await page.waitForSelector('[data-scene="Rank"] .pwa-scene-loading')
    assert.ok(pending.length)
    pending.splice(0).forEach(route => route.continue())
    await page.waitForSelector('[data-scene="Rank"] .pwa-scene-loading', { state: 'detached' })

    failed = true
    await navigate('push', 'Wiki', {})
    await page.locator('[data-scene="Wiki"]').getByText('页面加载失败').waitFor()
    await shot('load-error')
  } finally {
    await context.close()
    page = mainPage
  }
})

// Playwright 的 WebKit 不支持在离线状态下由 Service Worker 响应页面跳转
if (browserName === 'chromium') {
  await step('离线时可从 Service Worker 启动', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await new Promise(resolve => {
      server.close(resolve)
      server.closeAllConnections()
    })
    await page.reload()
    await page.waitForSelector('#splash', { state: 'detached' })
    await page.waitForSelector('[data-scene]')
  })
}

await step('没有未捕获的页面异常', async () => {
  assert.deepEqual(errors, [])
})

await browser.close()
server.close()
process.exit(0)
