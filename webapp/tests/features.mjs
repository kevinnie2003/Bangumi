/** 筛选、布局、日历与备份 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  WIDTH,
  back,
  button,
  choose,
  closePage,
  context,
  login,
  openPage,
  openSettings,
  overlay,
  page,
  scene,
  selectTab,
  settled,
  state,
  step,
  toggle,
  url,
  visible,
  finish
} from './setup.mjs'

state.isAiring = true

await step('登录', async () => {
  await page.goto(url)
  await login('right')
})

await step('进度: 网格布局与置顶', async () => {
  await openSettings()
  await choose('网格')
  await closePage()
  await selectTab('进度')
  const items = visible('.home-grid .grid-item')
  await items.filter({ hasText: '在玩游戏' }).first().tap()
  await overlay.locator('.card').waitFor()
  await overlay.getByRole('button', { name: '更多' }).tap()
  await page.getByText('置顶', { exact: true }).last().tap()
  await settled()
  while (await overlay.count()) {
    await page.mouse.click(WIDTH / 2, 30)
    await settled()
  }
  assert.match(await items.first().innerText(), /在玩游戏/)
  assert.equal(await items.first().locator('.grid-pin').count(), 1)
  await openSettings()
  await choose('列表')
  await closePage()
  await selectTab('进度')
  assert.match(await visible('.card').first().innerText(), /在玩游戏/)
})

await step('找条目: 按标签与年份筛选', async () => {
  await openPage('找条目')
  await button('筛选').tap()
  await overlay.getByText('科幻', { exact: true }).tap()
  await overlay.getByText('漫画改', { exact: true }).tap()
  await overlay.getByText('2024', { exact: true }).tap()
  await overlay.getByText('10 月', { exact: true }).tap()
  await overlay.getByText('查看结果', { exact: true }).tap()
  await visible('.item').filter({ hasText: '看过动画' }).waitFor()
  const query = new URL(state.reads.findLast(item => /\/p1\/subjects\?/.test(item))).searchParams
  assert.deepEqual(query.getAll('tags'), ['科幻', '漫画改'])
  assert.equal(query.get('tagsCat'), 'meta')
  assert.equal(query.get('year'), '2024')
  assert.equal(query.get('month'), '10')
  await closePage()
})

await step('条目: 翻译简介', async () => {
  await selectTab('进度')
  await visible('.card').filter({ hasText: '在玩游戏' }).first().locator('.title').tap()
  await button('翻译').tap()
  await overlay.getByText('译文: これはゲームです').waitFor()
  await page.mouse.click(WIDTH / 2, 30)
  await overlay.waitFor({ state: 'detached' })
  await back()
})

await step('条目页: 隐藏版块、添加跳转站点', async () => {
  await openSettings()
  await choose('版块顺序与显示')
  await settled()
  await toggle('显示简介').tap()
  await scene().getByRole('button', { name: '上移 吐槽' }).tap()
  await back()
  await choose('播放与跳转')
  await settled()
  await button('添加站点').tap()
  await overlay.locator('input').fill('自定义站点')
  await overlay.locator('textarea').fill('https://example.com/?q=[CN]&id=[ID]')
  await overlay.getByText('保存', { exact: true }).tap()
  await overlay.waitFor({ state: 'detached' })
  await back()
  await closePage()
  await selectTab('进度')
  await visible('.card').filter({ hasText: '在看动画' }).first().locator('.title').tap()
  await scene().getByText('条目吐槽').waitFor()
  assert.equal(await scene().getByText('简介第一行').count(), 0)
  await context.route('https://example.com/**', route => route.fulfill({ body: 'ok' }))
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    scene().getByText('自定义站点', { exact: true }).tap()
  ])
  await popup.waitForURL(/example\.com/)
  assert.equal(decodeURIComponent(popup.url()), 'https://example.com/?q=在看动画&id=11')
  await popup.close()
  await back()
})

await step('日历: 只添加尚未放送的章节', async () => {
  await selectTab('进度')
  await visible('.card')
    .filter({ hasText: '在看动画' })
    .first()
    .getByRole('button', { name: '更多' })
    .tap()
  await overlay.getByText('添加到日历', { exact: true }).tap()
  await page.evaluate(() => delete Navigator.prototype.canShare)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    overlay.getByText('保存日历文件', { exact: true }).tap()
  ])
  const file = readFileSync(await download.path(), 'utf8')
  assert.equal(file.match(/BEGIN:VEVENT/g).length, 1)
  assert.match(file, /在看动画 第12话/)
})

await step('条目: 加入目录, 看过时完成已放送的章节', async () => {
  await openSettings()
  await toggle('看过时完成全部章节').tap()
  await closePage()
  await selectTab('进度')
  await visible('.card').filter({ hasText: '在看动画' }).first().locator('.title').tap()
  await scene().getByText('条目吐槽').waitFor()
  await button('更多').tap()
  await overlay.getByText('加入目录', { exact: true }).tap()
  await overlay.getByText('我的目录').tap()
  await page.getByText('已加入目录').waitFor()
  assert.equal(state.writes.at(-1).path, '/v0/indices/3/subjects')
  assert.equal(state.writes.at(-1).body.subject_id, 11)
  await scene().locator('.collect').tap()
  await overlay.getByText('看过', { exact: true }).tap()
  await overlay.getByText('保存', { exact: true }).tap()
  await overlay.waitFor({ state: 'detached' })
  const { path: target, body } = state.writes.at(-1)
  assert.equal(target, '/v0/users/-/collections/11/episodes')
  assert.deepEqual(body, {
    episode_id: Array.from({ length: 11 }, (_, index) => 1000 + index),
    type: 2
  })
  await back()
})

await step('备份: 不含登录信息, 可以恢复', async () => {
  await openPage('本地备份')
  await page.evaluate(() => delete Navigator.prototype.canShare)
  const save = async label => {
    const [download] = await Promise.all([page.waitForEvent('download'), choose(label)])
    return readFileSync(await download.path(), 'utf8')
  }
  const csv = await save('导出为表格 (CSV)')
  assert.match(csv, /在看动画/)
  assert.match(csv, /在玩游戏/)
  const backup = await save('导出')
  assert.ok(!/TOKEN|REFRESH|AUTH/.test(backup), '备份中有登录信息')
  const { data } = JSON.parse(backup)
  assert.deepEqual(data.pins, [41])
  await page.evaluate(() => {
    localStorage.removeItem('bgm:pins')
    localStorage.removeItem('bgm:settings')
  })
  await scene()
    .locator('input[type=file]')
    .setInputFiles({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await page.waitForEvent('load')
  const pins = await page.evaluate(() => JSON.parse(localStorage.getItem('bgm:pins')))
  assert.deepEqual(pins, data.pins)
  await selectTab('进度')
  await visible('.card').first().waitFor()
})

await finish()
