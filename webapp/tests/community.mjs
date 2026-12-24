/** 社区: 发帖、短信、聊天室、好友与屏蔽 */
import assert from 'node:assert/strict'
import {
  back,
  button,
  closePage,
  login,
  openPage,
  overlay,
  page,
  scene,
  selectTab,
  settled,
  state,
  step,
  url,
  visible,
  finish
} from './setup.mjs'

await step('登录', async () => {
  await page.goto(url)
  await login('right')
})

await step('小组: 发新帖、加入', async () => {
  await openPage('小组')
  await visible('.item').filter({ hasText: '测试小组' }).first().tap()
  await settled()
  await button('发新帖').tap()
  await overlay.locator('.composer-heading').fill('新帖标题')
  await overlay.locator('textarea').fill('新帖内容')
  await overlay.getByText('发送', { exact: true }).tap()
  await overlay.waitFor({ state: 'detached' })
  const { path: target, body, isAuthed } = state.writes.findLast(({ method }) => method === 'POST')
  assert.equal(target, '/group/test/new_topic')
  assert.deepEqual(body, {
    formhash: 'HASH',
    title: '新帖标题',
    content: '新帖内容',
    submit: '发布'
  })
  assert.ok(isAuthed)
  await scene().getByText('主楼内容').waitFor()
  await back()
  await button('更多').tap()
  await overlay.getByText('加入小组', { exact: true }).tap()
  await settled()
  assert.equal(state.writes.at(-1).path, '/group/test/join')
  await back()
  await closePage()
})

await step('短信: 列表、查看、回复', async () => {
  await openPage('短信')
  await visible('.item').filter({ hasText: '短信标题' }).tap()
  await scene().getByText('对方的短信').waitFor()
  assert.equal(await scene().locator('.chat-bubble script, .chat-bubble [onclick]').count(), 0)
  assert.equal(await scene().locator('.chat-row[data-self=true]').count(), 1)
  await scene().locator('.topic-input').tap()
  await overlay.locator('textarea').fill('短信回复')
  await overlay.getByText('发送', { exact: true }).tap()
  await overlay.waitFor({ state: 'detached' })
  const { path: target, body } = state.writes.at(-1)
  assert.equal(target, '/pm/create.chii')
  assert.equal(body.msg_body, '短信回复')
  assert.equal(body.related, '7')
  await back()
  await closePage()
})

await step('Dollars: 查看、发送', async () => {
  await openPage('Dollars')
  await scene().getByText('聊天内容').waitFor()
  await scene().locator('.topic-input').tap()
  await overlay.locator('textarea').fill('大家好')
  await overlay.getByText('发送', { exact: true }).tap()
  await overlay.waitFor({ state: 'detached' })
  const { path: target, body } = state.writes.at(-1)
  assert.equal(target, '/dollars')
  assert.equal(body.message, '大家好')
  await closePage()
})

await step('用户: 加为好友、发短信、备注', async () => {
  await selectTab('时间胶囊')
  await visible('.timeline-item').filter({ hasText: '一条吐槽' }).locator('.avatar').first().tap()
  await scene().getByText('@other').waitFor()
  await button('更多').tap()
  await overlay.getByText('加为好友', { exact: true }).tap()
  await page.getByText('已加为好友').waitFor()
  assert.equal(state.writes.at(-1).path, '/connect/2')
  await button('更多').tap()
  await overlay.getByText('发短信', { exact: true }).tap()
  await overlay.locator('.composer-heading').fill('你好')
  await overlay.locator('textarea').fill('短信内容')
  await overlay.getByText('发送', { exact: true }).tap()
  await overlay.waitFor({ state: 'detached' })
  assert.deepEqual(state.writes.at(-1).body, {
    formhash: 'HASH',
    msg_receivers: 'other',
    msg_title: '你好',
    msg_body: '短信内容'
  })
  await button('更多').tap()
  await overlay.getByText('设置备注', { exact: true }).tap()
  await overlay.locator('textarea, input').first().fill('朋友')
  await overlay.locator('.button-main').tap()
  await scene().getByText('· 朋友').waitFor()
  await back()
})

await step('帖子: 收藏、屏蔽用户', async () => {
  await selectTab('超展开')
  await visible('.item').first().tap()
  await scene().getByText('主楼内容').waitFor()
  await button('收藏').tap()
  const post = scene().getByText('回复内容2', { exact: true })
  await post.waitFor()
  await scene().locator('.post').nth(1).getByRole('button', { name: '更多' }).tap()
  await overlay.getByText(/^屏蔽/).first().tap()
  await settled()
  if (await overlay.count()) await overlay.getByText('屏蔽', { exact: true }).last().tap()
  await post.waitFor({ state: 'detached' })
  await back()
  await selectTab('时间胶囊')
  await visible('.day').first().waitFor()
  assert.equal(await scene().getByText('一条吐槽').count(), 0)
  await openPage('帖子收藏')
  await visible('.item').filter({ hasText: '帖子0' }).waitFor()
  await closePage()
})

await finish()
