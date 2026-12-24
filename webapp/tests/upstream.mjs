/** 模拟的上游接口: 固定数据, 写请求只记录不发送 */

const HOST = 'https://bgm.tv'
const HOUR = 3600
const now = Math.floor(Date.now() / 1000)

const GIF_DATA = 'R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='
const GIF = Buffer.from(GIF_DATA, 'base64')
const IMAGE = `data:image/gif;base64,${GIF_DATA}`

const avatar = { small: IMAGE, medium: IMAGE, large: IMAGE }
const images = { ...avatar, common: IMAGE, grid: IMAGE }
export const USER = { id: 1, username: 'smoke', nickname: '冒烟测试', sign: '', avatar }
const OTHER = { id: 2, username: 'other', nickname: '路人', sign: '签名', avatar, joinedAt: now }

const rating = { rank: 1, score: 8.5, total: 55, count: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }
const NAMES = { 11: '在看动画', 12: '看过动画', 41: '在玩游戏', 21: '在读书籍' }
const typeOf = id => ({ 1: 2, 2: 1, 4: 4 }[Math.floor(id / 10)])

const slim = id => ({
  id,
  name: `Subject ${id}`,
  nameCN: NAMES[id] || `条目${id}`,
  type: typeOf(id) || 2,
  images,
  info: '12话 / 2026年10月1日',
  rating,
  metaTags: []
})

const episodes = Array.from({ length: 12 }, (_, index) => ({
  id: 1000 + index,
  subjectID: 11,
  sort: index + 1,
  type: 0,
  disc: 0,
  name: `Episode ${index + 1}`,
  nameCN: `第${index + 1}集`,
  duration: '24:00',
  airdate: '2026-10-01',
  comment: index,
  desc: ''
}))

const page = data => ({ data, total: data.length })

const subjectHome = id => ({
  subject: {
    ...slim(id),
    airtime: { date: '2026-10-01', year: 2026, month: 10, weekday: 4 },
    collection: { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 },
    eps: 12,
    volumes: 0,
    infobox: [{ key: '中文名', values: [{ v: NAMES[id] }] }],
    summary: id === 41 ? 'これはゲームです' : '简介第一行\n'.repeat(12),
    tags: [{ name: '科幻', count: 9 }]
  },
  episodes,
  characters: [],
  staff: [],
  relations: [{ subject: slim(12), relation: { cn: '续集' } }],
  recs: [],
  comments: [{ id: 1, user: OTHER, type: 2, rate: 8, comment: '条目吐槽', updatedAt: now }],
  reviews: [],
  indexes: [],
  topics: []
})

const reply = (id, content, creator = OTHER, replies = []) => ({
  id,
  creatorID: creator.id,
  creator,
  createdAt: now - HOUR,
  content,
  state: 0,
  replies
})

const group = { id: 1, name: 'test', title: '测试小组', icon: avatar, members: 1 }

export const TOPIC_ID = 500

export function createUpstream() {
  const state = {
    /** 写请求 */
    writes: [],
    /** next.bgm.tv 的读取地址 */
    reads: [],
    marks: new Map(),
    replies: Array.from({ length: 30 }, (_, index) => reply(600 + index, `回复内容${index + 2}`)),
    isWriteFailing: false,
    /** 最后一话尚未放送 */
    isAiring: false,
    /** api.bgm.tv 无响应 */
    isStalled: false
  }

  const collection = id => ({
    subject_id: id,
    subject_type: typeOf(id),
    type: id === 12 ? 2 : 3,
    rate: 0,
    comment: '',
    tags: [],
    ep_status: state.marks.size,
    vol_status: 0,
    private: false,
    updated_at: '2026-12-01T00:00:00+08:00',
    subject: {
      id,
      type: typeOf(id),
      name: `Subject ${id}`,
      name_cn: NAMES[id],
      images,
      date: '2026-10-01',
      eps: 12,
      volumes: 0,
      score: 8.5,
      rank: 1,
      tags: []
    }
  })

  /** 浏览器直连的 api.bgm.tv */
  function api({ method, url, headers, body }) {
    const { pathname, searchParams } = url
    const isAuthed = headers.authorization === 'Bearer TOKEN'
    // MyMemory
    if (pathname === '/get') {
      const translatedText = `译文: ${searchParams.get('q')}`
      return { json: { responseStatus: 200, responseData: { translatedText } } }
    }
    if (pathname === '/v0/me') return isAuthed ? { json: USER } : { status: 401 }
    if (method !== 'GET') {
      state.writes.push({ method, path: pathname, body: JSON.parse(body) })
      if (!isAuthed) return { status: 401, json: {} }
      if (state.isWriteFailing) return { status: 500, json: { description: '模拟的失败' } }
      const input = JSON.parse(body)
      if (/\/episodes$/.test(pathname))
        input.episode_id.forEach(id => state.marks.set(id, input.type))
      return { status: 204 }
    }
    if (/\/collections\/\d+\/episodes$/.test(pathname)) {
      const data = episodes.map((episode, index) => ({
        episode: {
          ...episode,
          ...(state.isAiring && index === episodes.length - 1 && { airdate: '2099-01-01' })
        },
        type: state.marks.get(episode.id) || 0
      }))
      return { json: page(data) }
    }
    const single = pathname.match(/\/collections\/(\d+)$/)
    if (single) return { json: collection(Number(single[1])) }
    if (/\/collections$/.test(pathname)) {
      const type = Number(searchParams.get('subject_type'))
      const status = Number(searchParams.get('type'))
      const ids = Object.keys(NAMES)
        .map(Number)
        .filter(id => typeOf(id) === type && collection(id).type === status)
      return { json: Number(searchParams.get('offset')) ? page([]) : page(ids.map(collection)) }
    }
    return { status: 404, json: {} }
  }

  function next({ url }) {
    const path = url.pathname.replace('/p1', '')
    state.reads.push(url.href)
    if (path === '/subjects') return page([slim(12)])
    if (path === '/wiki/recent/subjects') return [{ id: 11, createdAt: now }]
    if (path === '/groups' || path === '/users/smoke/groups') return page([group])
    if (path === '/groups/test') {
      return {
        ...group,
        cat: 1,
        description: '小组简介',
        createdAt: now,
        creator: OTHER,
        topics: 1
      }
    }
    if (path === '/groups/test/topics') return next({ url: new URL('/p1/rakuen/topics', url) })
    const subject = path.match(/^\/subjects\/(\d+)(\/\w+)?$/)
    if (subject) {
      if (subject[2] === '/home') return subjectHome(Number(subject[1]))
      if (subject[2] === '/episodes') return page(episodes)
      if (subject[2] === '/comments') return page(subjectHome(11).comments)
      if (subject[2] === '/collects') {
        const interest = { id: 1, type: 2, rate: 7, comment: '', tags: [], updatedAt: now }
        return page([{ user: OTHER, interest }])
      }
      return subject[2] ? page([]) : slim(Number(subject[1]))
    }
    if (/\/collections\/subjects$/.test(path)) {
      const type = Number(url.searchParams.get('subjectType'))
      const interest = { id: 1, type: 3, rate: 0, comment: '', tags: [], updatedAt: now }
      const ids = [11, 41, 21].filter(id => typeOf(id) === type)
      return page(
        url.searchParams.get('type') === '3' ? ids.map(id => ({ ...slim(id), interest })) : []
      )
    }
    if (path === '/rakuen/topics' || path === '/groups/-/topics') {
      return page(
        Array.from({ length: 40 }, (_, index) => ({
          type: 'group',
          id: TOPIC_ID + index,
          title: `帖子${index}`,
          creator: OTHER,
          creatorID: OTHER.id,
          replyCount: 30,
          createdAt: now,
          updatedAt: now,
          group
        }))
      )
    }
    if (/^\/groups\/-\/topics\/\d+$/.test(path)) {
      return {
        id: TOPIC_ID,
        title: '帖子0',
        creator: OTHER,
        creatorID: OTHER.id,
        createdAt: now - HOUR,
        updatedAt: now,
        replyCount: 30,
        group,
        replies: [reply(599, '[b]主楼内容[/b]'), ...state.replies]
      }
    }
    if (path === '/timeline' || /\/timeline$/.test(path)) {
      const item = { uid: 2, user: OTHER, source: { name: 'web' }, replies: 0, createdAt: now }
      return url.searchParams.get('until')
        ? []
        : [
            { ...item, id: 9, cat: 5, type: 1, memo: { status: { tsukkomi: '一条吐槽' } } },
            {
              ...item,
              id: 8,
              cat: 3,
              type: 10,
              memo: { subject: [{ subject: slim(11), comment: '', rate: 8 }] }
            }
          ]
    }
    if (path === '/calendar') {
      return Object.fromEntries(
        [1, 2, 3, 4, 5, 6, 7].map(day => [day, [{ subject: slim(11), watchers: 5 }]])
      )
    }
    if (path === '/trending/subjects') return page([{ subject: slim(11), count: 5 }])
    if (path === '/search/subjects') return page([slim(12)])
    if (path === '/users/smoke/indexes') {
      return page([
        { id: 3, title: '我的目录', total: 1, user: USER, createdAt: now, updatedAt: now }
      ])
    }
    const user = [USER, OTHER].find(({ username }) => path === `/users/${username}`)
    if (user) {
      return {
        ...user,
        joinedAt: now,
        bio: '',
        site: '',
        location: '',
        networkServices: [],
        stats: {
          subject: { 2: { 2: 1, 3: 1 }, 4: { 3: 1 } },
          blog: 0,
          friend: 0,
          group: 0,
          index: { create: 0 }
        }
      }
    }
    return page([])
  }

  const html = (body, headers = []) =>
    new Response(`<!DOCTYPE html><html><body>${body}</body></html>`, {
      headers: [['Content-Type', 'text/html; charset=utf-8'], ...headers]
    })
  const formhash = value => `<form><input type="hidden" name="formhash" value="${value}"></form>`
  const redirect = (Location, headers = []) =>
    new Response(null, { status: 302, headers: [['Location', Location], ...headers] })

  const field = (name, value) => `<input type="hidden" name="${name}" value="${value}">`

  /** 登录后才能查看的网页 */
  const PAGES = {
    '/group/test': `<div id="groupJoinAction"><a href="/group/test/join?gh=HASH">加入</a></div>`,
    '/group/test/new_topic': `<form action="/group/test/new_topic" method="post">
      ${field('formhash', 'HASH')}<input name="title"><textarea name="content"></textarea>
      <input type="submit" name="submit" value="发布"></form>`,
    '/pm/inbox.chii': `<a class="pm-conversation-item pm_new" href="/pm/conversation/7.chii">
      <span class="avatarNeue" style="background-image:url('${IMAGE}')"></span>
      <span class="pm-conversation-name">路人</span>
      <small class="pm-conversation-date">2小时前</small>
      <div class="pm-conversation-desc">短信标题 / 内容</div></a>`,
    '/pm/conversation/7.chii': `<div class="pm-chat-title"><strong><a class="l" href="/user/other">路人</a></strong></div>
      <div class="pm-message-list"><div class="pm-thread-label">短信标题</div>
      <div class="pm-message"><div class="pm-message-body">对方的短信<script>throw 1</script>
        <b onclick="throw 1">粗体</b></div><div class="pm-message-info"><small>10:00 / del</small></div></div>
      <div class="pm-message pm-message-self"><div class="pm-message-body">自己的短信</div></div></div>
      <form action="/pm/create.chii" method="post">${field('formhash', 'HASH')}${field(
      'related',
      '7'
    )}
      <textarea name="msg_body"></textarea></form>`,
    '/pm/compose/2.chii': `<form action="/pm/create.chii" method="post">${field('formhash', 'HASH')}
      ${field(
        'msg_receivers',
        'other'
      )}<input name="msg_title"><textarea name="msg_body"></textarea></form>`,
    '/dollars': `<div id="chatList"><ul><li id="chat_1"><div class="icon"><img class="avatar" src="${IMAGE}"><p>路人</p></div>
      <div class="content" style="background: #EF5350"><p>聊天内容</p></div></li></ul></div>`
  }

  function web({ method, url, headers, body }) {
    const isAuthed = /chii_auth=AUTH/.test(headers.get('cookie') || '')
    if (method === 'GET' && PAGES[url.pathname]) {
      return html(isAuthed ? PAGES[url.pathname] : '<div class="guest"></div>')
    }
    switch (`${method} ${url.pathname}`) {
      case 'GET /settings':
        return html(isAuthed ? formhash('HASH') : '', [['Set-Cookie', 'chii_sid=S1; path=/']])
      case 'GET /login':
        return html(formhash('LOGIN'), [['Set-Cookie', 'chii_sec_id=SEC; path=/']])
      case 'GET /signup/captcha':
        return new Response(GIF, { headers: { 'Content-Type': 'image/gif' } })
      case 'POST /FollowTheRabbit':
        return new URLSearchParams(body).get('captcha_challenge_field') === 'right'
          ? redirect(`${HOST}/`, [['Set-Cookie', 'chii_auth=AUTH; path=/; HttpOnly']])
          : html('<p class="text">验证码错误</p>')
      case 'GET /oauth/authorize':
        return html(formhash('OAUTH'))
      case 'POST /oauth/authorize':
        return redirect(`${HOST}/dev/app?code=CODE`)
      case 'POST /oauth/access_token':
        return Response.json({
          access_token: 'TOKEN',
          refresh_token: 'REFRESH',
          expires_in: 604800
        })
      case 'GET /json/notify':
        return Response.json({ notify_count: 0 })
      default:
    }
    if (method === 'POST' || /^\/(like|connect)(\/|$)|\/join$/.test(url.pathname)) {
      state.writes.push({
        method,
        path: url.pathname,
        isAuthed,
        body: Object.fromEntries(new URLSearchParams(body))
      })
      if (state.isWriteFailing) return new Response('', { status: 502 })
      if (/\/new_reply$/.test(url.pathname)) {
        state.replies.push(reply(900, new URLSearchParams(body).get('content'), USER))
      }
      if (url.pathname === '/group/test/new_topic')
        return redirect(`${HOST}/group/topic/${TOPIC_ID}`)
      return Response.json({ status: 'ok' })
    }
    return html('')
  }

  /** 经 Worker 转发的请求 */
  async function fetch(input, init = {}) {
    const url = new URL(input)
    const request = {
      method: init.method || 'GET',
      url,
      headers: new Headers(init.headers),
      body: init.body ? new TextDecoder().decode(init.body) : ''
    }
    if (url.host === 'next.bgm.tv') return Response.json(next(request))
    if (url.origin === HOST) return web(request)
    if (url.host === 'api.bgm.tv') {
      const { status = 200, json } = api({
        ...request,
        headers: Object.fromEntries(request.headers)
      })
      return new Response(json ? JSON.stringify(json) : null, { status })
    }
    return new Response('', { status: 404 })
  }

  return { state, api, fetch }
}
