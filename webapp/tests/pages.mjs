/** 逐一打开全部页面与设置 */
import assert from 'node:assert/strict'
import {
  WIDTH,
  back,
  button,
  closePage,
  isOn,
  login,
  openSettings,
  page,
  scene,
  selectTab,
  settled,
  step,
  toggle,
  url,
  visible,
  finish
} from './setup.mjs'

await step('登录', async () => {
  await page.goto(url)
  await login('right')
})

await step('全部功能都能打开', async () => {
  await selectTab('发现')
  await visible('.discovery-menu button').filter({ hasText: '全部' }).tap()
  await settled()
  const entries = visible('.discovery-menu button')
  const labels = await entries.allInnerTexts()
  assert.ok(labels.length > 20, `只有 ${labels.length} 个入口`)
  for (const label of labels) {
    await entries.filter({ hasText: label }).first().tap()
    await settled()
    assert.equal(await page.locator('.scene').count(), 3, `没有打开${label}`)
    assert.equal(await scene().getByText('页面出错了').count(), 0, `${label}出错`)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), WIDTH, label)
    await back()
  }
  await back()
})

await step('设置中的开关都能切换', async () => {
  await openSettings()
  const labels = await scene()
    .getByRole('switch')
    .evaluateAll(list => list.map(element => element.getAttribute('aria-label')))
  assert.ok(labels.length > 20)
  const before = await page.evaluate(() => localStorage.getItem('bgm:settings'))
  for (const label of labels) {
    const value = await isOn(label)
    await toggle(label).tap()
    assert.equal(await isOn(label), !value, `${label}没有切换`)
    await toggle(label).tap()
    assert.equal(await isOn(label), value, `${label}没有还原`)
  }
  await toggle('深色主题使用纯黑').tap()
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    'rgb(22, 22, 24)'
  )
  await toggle('深色主题使用纯黑').tap()
  const after = await page.evaluate(() => localStorage.getItem('bgm:settings'))
  const sorted = text =>
    JSON.parse(text || '{}', (_, value) => (Array.isArray(value) ? [...value].sort() : value))
  if (before) assert.deepEqual(sorted(after), sorted(before))
  await closePage()
})

await finish()
