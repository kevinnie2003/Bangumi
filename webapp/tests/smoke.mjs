/**
 * 冒烟测试: 登录与常用操作
 *
 * npm run build && npm test
 * BROWSER=webkit npm test
 */
import assert from 'node:assert/strict'
import {
  state,
  url,
  browserName,
  context,
  page,
  scene,
  visible,
  button,
  overlay,
  settled,
  back,
  selectTab,
  progress,
  fillLogin,
  login,
  step,
  WIDTH,
  HEIGHT,
  HOME_INDICATOR,
  finish
} from './setup.mjs'

await step('未登录时可以打开, 验证码错误时提示并可重试', async () => {
  await page.goto(url)
  await button('登录').tap()
  await fillLogin('wrong')
  await scene().locator('.login-error').waitFor()
  await fillLogin('right')
  await visible('.card').first().waitFor()
})

await step('进度: 动画、书籍、游戏都在列', async () => {
  const text = await visible('.card').allInnerTexts()
  ;['在看动画', '在读书籍', '在玩游戏'].forEach(name =>
    assert.ok(
      text.some(item => item.includes(name)),
      `缺少${name}`
    )
  )
  await button('游戏').tap()
  await settled()
  const box = await visible('.card').filter({ hasText: '在玩游戏' }).last().boundingBox()
  assert.equal(Math.round(box.x), 0, '没有切换到游戏')
  await button('全部').tap()
  await settled()
})

await step('标记进度: 立即显示, 失败时还原', async () => {
  assert.equal(await progress(), '0/12')
  await scene()
    .getByRole('button', { name: /看过第/ })
    .first()
    .tap()
  assert.equal(await progress(), '1/12')
  await settled()
  assert.deepEqual(state.writes.at(-1), {
    method: 'PATCH',
    path: '/v0/users/-/collections/11/episodes',
    body: { episode_id: [1000], type: 2 }
  })
  state.isWriteFailing = true
  await scene()
    .getByRole('button', { name: /看过第/ })
    .first()
    .tap()
  await page.getByText('模拟的失败').waitFor()
  assert.equal(await progress(), '1/12')
  state.isWriteFailing = false
})

await step('条目页: 修改收藏', async () => {
  await visible('.card').filter({ hasText: '在看动画' }).first().locator('.title').tap()
  await scene().getByText('条目吐槽').waitFor()
  await scene().locator('.collect').tap()
  await overlay.locator('textarea').fill('我的吐槽')
  await overlay.getByText('看过', { exact: true }).tap()
  await overlay.getByText('保存', { exact: true }).tap()
  await overlay.waitFor({ state: 'detached' })
  const { path: target, body } = state.writes.at(-1)
  assert.equal(target, '/v0/users/-/collections/11')
  assert.equal(body.type, 2)
  assert.equal(body.comment, '我的吐槽')
  assert.match(await scene().locator('.collect').innerText(), /看过/)
  await back()
})

await step('返回动画未结束时打开其他页面, 页面仍可操作', async () => {
  const titles = visible('.card').locator('.title')
  const tapAt = async locator => {
    const box = await locator.boundingBox()
    await page.touchscreen.tap(box.x + 20, box.y + box.height / 2)
  }
  const first = await titles.nth(0).boundingBox()
  const second = await titles.nth(1).boundingBox()
  for (let index = 0; index < 4; index++) {
    const { x, y } = index % 2 ? first : second
    await page.touchscreen.tap(x + 20, y + 8)
    await settled()
    await tapAt(scene().getByRole('button', { name: '返回' }))
    await page.waitForTimeout(120)
  }
  await page.touchscreen.tap(second.x + 20, second.y + 8)
  await settled()
  assert.equal(await page.locator('.scene').count(), 2, '残留了已返回的页面')
  await tapAt(scene().getByRole('button', { name: '返回' }))
  await settled()
  assert.equal(await page.locator('.scene').count(), 1, '返回按钮没有反应')
})

await step('超展开: 看帖、跳到最后一楼、回复', async () => {
  await selectTab('超展开')
  await visible('.item').first().tap()
  await scene().getByText('主楼内容').waitFor()
  await button('最后一楼').tap()
  await scene().getByText('回复内容31', { exact: true }).waitFor()
  await settled()
  const box = await scene().getByText('回复内容31', { exact: true }).boundingBox()
  assert.ok(box.y > 0 && box.y < HEIGHT, `最后一楼不在屏幕内 ${box.y}`)

  await scene().locator('.topic-input').tap()
  await overlay.locator('textarea').fill('测试回复')
  await overlay.getByText('发送', { exact: true }).tap()
  await overlay.waitFor({ state: 'detached' })
  const { path: target, body, isAuthed } = state.writes.at(-1)
  assert.equal(target, '/group/topic/500/new_reply')
  assert.equal(body.content, '测试回复')
  assert.equal(body.formhash, 'HASH')
  assert.ok(isAuthed, '回复时没有带上登录信息')

  // 服务器出错时内容可能已提交, 只提交一次并保留草稿
  const { length } = state.writes
  state.isWriteFailing = true
  await scene().locator('.topic-input').tap()
  await overlay.locator('textarea').fill('失败的回复')
  await overlay.getByText('发送', { exact: true }).tap()
  await page.getByText('没有收到提交结果').waitFor()
  assert.equal(state.writes.length, length + 1)
  assert.equal(await overlay.locator('textarea').inputValue(), '失败的回复')
  state.isWriteFailing = false
  await page.mouse.click(WIDTH / 2, 40)
  await overlay.waitFor({ state: 'detached' })
  await back()
})

await step('时光机: 头图处可以滚动, 可切换状态与游戏', async () => {
  await selectTab('时光机')
  await visible('.grid-item, .profile-list .item').filter({ hasText: '在看动画' }).first().waitFor()
  const scroller = visible('.scroll').first()
  await scroller.evaluate(element => element.scrollTo(0, 60))
  assert.equal(await scroller.evaluate(element => element.scrollTop), 60)
  await scroller.evaluate(element => element.scrollTo(0, 0))
  await scene().locator('.profile-tab').filter({ hasText: '看过' }).tap()
  await visible('.profile-list .item').filter({ hasText: '看过动画' }).waitFor()
  await scene().locator('.profile-tabs .pill').tap()
  await overlay.getByText('游戏', { exact: true }).tap()
  await scene().locator('.profile-tab').nth(2).tap()
  await visible('.profile-list .item').filter({ hasText: '在玩游戏' }).waitFor()
})

await step('列表: 首屏直接显示, 滚动后不留空白', async () => {
  await selectTab('超展开')
  await visible('.item').nth(5).waitFor()
  /** 屏幕内尚未渲染的项目数 */
  const blanks = () =>
    visible('.scroll')
      .first()
      .evaluate(async (scroller, height) => {
        const count = () =>
          [...scroller.querySelectorAll('.item')].filter(item => {
            const { top, bottom } = item.getBoundingClientRect()
            return bottom > 0 && top < height && item.innerText.trim() === ''
          }).length
        const frame = () => new Promise(requestAnimationFrame)
        const first = count()
        const scrolled = []
        for (let index = 1; index <= 6; index++) {
          scroller.scrollTo(0, index * 400)
          await frame()
          scrolled.push(count())
        }
        await frame()
        await frame()
        const settled = count()
        const isScrolled = scroller.scrollTop > 800
        scroller.scrollTo(0, 0)
        return { first, scrolled, settled, isScrolled }
      }, HEIGHT)
  const result = await blanks()
  console.log(`  空白项目: ${JSON.stringify(result)}`)
  assert.equal(result.isScrolled, true, '列表太短')
  assert.equal(result.first, 0)
  assert.equal(result.settled, 0)
})

await step('时间胶囊、发现、每日放送、搜索', async () => {
  await selectTab('时间胶囊')
  await visible('.timeline-item').filter({ hasText: '一条吐槽' }).waitFor()
  await selectTab('发现')
  await button('每日放送').tap()
  await visible('.item').filter({ hasText: '在看动画' }).first().waitFor()
  await back()
  await button('搜索').tap()
  await scene().locator('input[type=search]').fill('动画')
  await button('搜索').tap()
  await visible('.item').filter({ hasText: '看过动画' }).waitFor()
  await back()
})

await step('底部标签在小横条上方, 页面没有横向溢出', async () => {
  const boxes = await page.locator('.tab-item').evaluateAll(list =>
    list.map(element => {
      const range = document.createRange()
      range.selectNode(element.lastChild)
      return range.getBoundingClientRect().bottom
    })
  )
  assert.equal(boxes.length, 5)
  const limit = browserName === 'chromium' ? HEIGHT - HOME_INDICATOR : HEIGHT
  boxes.forEach(bottom => assert.ok(bottom <= limit, `标签文字底部 ${bottom} 超过 ${limit}`))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), WIDTH)
})

await step('接口无响应时改用备用接口', async () => {
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('bangumi-web')
        request.onerror = reject
        request.onsuccess = () => {
          const transaction = request.result.transaction('cache', 'readwrite')
          transaction.objectStore('cache').clear()
          transaction.oncomplete = () => {
            request.result.close()
            resolve()
          }
        }
      })
  )
  state.isStalled = true
  try {
    await page.reload()
    await selectTab('进度')
    await visible('.card').filter({ hasText: '在看动画' }).first().waitFor()
  } finally {
    state.isStalled = false
  }
})

await step('清除缓存后重新加载, 退出后可再次登录', async () => {
  const openSettings = async () => {
    await selectTab('时光机')
    await button('设置').tap()
    await settled()
  }
  await openSettings()
  await scene().getByText('清除缓存', { exact: true }).tap()
  await back()
  await visible('.profile-list .item').filter({ hasText: '在玩游戏' }).first().waitFor()
  await selectTab('进度')
  await visible('.card').filter({ hasText: '在看动画' }).first().waitFor()

  await openSettings()
  await scene().getByText('退出登录', { exact: true }).tap()
  await overlay.getByText('退出登录', { exact: true }).last().tap()
  await settled()
  await selectTab('进度')
  await login('right')
})

await step('重新打开后保持登录, 离线时显示缓存', async () => {
  await page.reload()
  await visible('.card').first().waitFor()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForTimeout(1000)
  // WebKit 离线模式下 Service Worker 的响应不可用
  if (browserName !== 'chromium') return
  await context.setOffline(true)
  await page.reload()
  await visible('.card').filter({ hasText: '在看动画' }).first().waitFor()
  await context.setOffline(false)
})

await step('恢复到上次的页面, 已去掉的页面停在上一页', async () => {
  const restore = async stack => {
    await page.goto(`${url}/_ics`)
    await page.evaluate(
      value => localStorage.setItem('bgm:navigation', value),
      JSON.stringify({ tab: 'discovery', time: Date.now(), stack })
    )
    await page.goto(url)
    await page.locator('.scene').nth(1).waitFor({ state: 'attached' })
    await settled()
    return page.locator('.scene').count()
  }
  const more = { name: 'More', params: {} }
  assert.equal(await restore([more, { name: 'Tags', params: {} }]), 3)
  assert.equal(await restore([more, { name: 'Tinygrail', params: {} }]), 2)
  await scene().getByText('全部功能').waitFor()
  await back()
  await selectTab('进度')
})

await step('沿用旧版的登录与主题, 并清除旧版缓存', async () => {
  await context.clearCookies()
  // 在不加载应用的地址上清空数据, 写入旧版格式的数据
  await page.goto(`${url}/icons/icon-180.png`)
  await page.evaluate(async () => {
    const [registration] = await navigator.serviceWorker.getRegistrations()
    await registration?.unregister()
    localStorage.clear()
    await caches.open('shell-old')
    const data = {
      'User|accessToken|state': { access_token: 'TOKEN', refresh_token: 'REFRESH' },
      'User|userCookie|state': { cookie: 'chii_sid=S1; chii_auth=AUTH; other=1', userAgent: '' },
      'User|userInfo|state': { id: 1 },
      'System|setting|state': { autoColorScheme: false },
      'Theme|mode|state': 'light'
    }
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('bangumi-pwa', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('async-storage')
      request.onerror = reject
      request.onsuccess = () => {
        const transaction = request.result.transaction('async-storage', 'readwrite')
        const store = transaction.objectStore('async-storage')
        Object.entries(data).forEach(([key, value]) => store.put(JSON.stringify(value), key))
        transaction.oncomplete = () => {
          request.result.close()
          resolve()
        }
      }
    })
  })
  await page.goto(url)
  await visible('.card').filter({ hasText: '在看动画' }).first().waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(async () => !(await caches.keys()).includes('shell-old'))
  const { cookies } = await page.evaluate(
    () => JSON.parse(localStorage.getItem('bgm:session')).current
  )
  assert.deepEqual(cookies, { chii_sid: 'S1', chii_auth: 'AUTH' })
})

await finish()
