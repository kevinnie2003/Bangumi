/** 发帖、短信、好友、小组、Dollars 等需要网页登录的操作 */
import { p1, v0 } from './api'
import { finalUrlOf, HttpError } from './http'
import { formhashOf, getFormhash, HOST, resetFormhash, webRequest } from './session'
import type { Interest, Page, SlimBlog, SlimGroup, SlimIndex, SlimMono, User } from './types'

const parseHtml = (html: string) => new DOMParser().parseFromString(html, 'text/html')

/** 站点的提示页内容 */
const noticeOf = (document: Document) =>
  document
    .querySelector('#colunmNotice .text, #colunmNotice, .message')
    ?.textContent?.replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || ''

async function fetchPage(path: string) {
  const response = await webRequest(path)
  const html = await response.text()
  if (!response.ok) throw new HttpError(response.status, '', HOST + path)
  if (!formhashOf(html) && /class="guest/.test(html)) {
    resetFormhash()
    throw new Error('网页登录已过期, 请重新登录')
  }
  return parseHtml(html)
}

type Fields = Record<string, string | number>

const FIELD_SELECTOR = 'input[name], textarea[name], select[name]'

/** 表单当前的内容, 与浏览器提交时一致 */
export function formFields(form: Element): Fields {
  const fields: Fields = {}
  form.querySelectorAll<HTMLInputElement>(FIELD_SELECTOR).forEach(input => {
    const type = input.getAttribute('type')
    if ((type === 'checkbox' || type === 'radio') && !input.hasAttribute('checked')) return
    if (type === 'file' || type === 'button') return
    const selected = input.querySelector('option[selected]') || input.querySelector('option')
    fields[input.name] =
      (selected ? selected.getAttribute('value') : input.getAttribute('value')) ||
      (input.tagName === 'TEXTAREA' ? input.textContent : '') ||
      ''
  })
  return fields
}

/**
 * 填写并提交网页上的表单, 返回提交后的页面
 * 提交后结果不明时不重试, 以免重复发布
 */
async function submitPage(path: string, values: Fields) {
  const document = await fetchPage(path)
  const form = Array.from(document.querySelectorAll('form')).find(item =>
    Object.keys(values).every(name => item.querySelector(`[name="${name}"]`))
  )
  if (!form) throw new Error(noticeOf(document) || '当前账号没有权限进行这项操作')
  const action = form.getAttribute('action') || path
  const response = await webRequest(action, { form: { ...formFields(form), ...values } })
  if (!response.ok) throw new Error('没有收到提交结果, 请确认后再试')
  return { url: finalUrlOf(response), document: parseHtml(await response.text()) }
}

// ---------------------------------------------------------------- 发帖

export type TopicTarget = { kind: 'group'; name: string } | { kind: 'subject'; id: number }

/** 发新帖, 返回帖子 ID */
export async function createTopic(target: TopicTarget, title: string, content: string) {
  const path =
    target.kind === 'group' ? `/group/${target.name}/new_topic` : `/subject/${target.id}/topic/new`
  const { url, document } = await submitPage(path, { title, content })
  const id = Number(url.match(/\/topic\/(\d+)/)?.[1])
  if (!id) throw new Error(noticeOf(document) || '没有收到提交结果, 请到讨论列表确认')
  return id
}

/** 发日志, 返回日志 ID */
export async function createBlog(title: string, content: string) {
  const { url, document } = await submitPage('/blog/create', { title, content })
  const id = Number(url.match(/\/blog\/(\d+)/)?.[1])
  if (!id) throw new Error(noticeOf(document) || '没有收到提交结果, 请到日志列表确认')
  return id
}

// ---------------------------------------------------------------- 短信

export interface Conversation {
  id: string
  name: string
  avatar: string
  title: string
  time: string
  isUnread: boolean
}

const textOf = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim() || ''

const backgroundOf = (element: Element | null) =>
  (element?.getAttribute('style')?.match(/url\(['"]?([^'")]+)/)?.[1] || '').replace(
    /^\/\//,
    'https://'
  )

export async function fetchConversations(box: 'inbox' | 'outbox', offset: number) {
  const size = 30
  const page = Math.floor(offset / size) + 1
  const document = await fetchPage(`/pm/${box}.chii?page=${page}`)
  const data = Array.from(
    document.querySelectorAll('a.pm-conversation-item'),
    (row): Conversation => ({
      id: row.getAttribute('href')?.match(/\/conversation\/(\d+)/)?.[1] || '',
      name: textOf(row.querySelector('.pm-conversation-name')),
      avatar: backgroundOf(row.querySelector('.avatarNeue')),
      title: textOf(row.querySelector('.pm-conversation-desc')),
      time: textOf(row.querySelector('.pm-conversation-date')),
      isUnread:
        row.classList.contains('pm_new') || !!row.querySelector('.pm_new, .pm-conversation-unread')
    })
  ).filter(item => item.id)
  const hasNext = !!document.querySelector(`.page_inner a[href*="page=${page + 1}"]`)
  return { data, total: hasNext ? undefined : offset + data.length } as Page<Conversation>
}

export interface Message {
  key: number
  type: 'label' | 'message'
  isSelf: boolean
  avatar: string
  /** 已去除脚本的 HTML */
  content: string
  time: string
}

export interface Chat {
  name: string
  username: string
  messages: Message[]
}

const SAFE_TAGS = new Set([
  'BR',
  'P',
  'DIV',
  'SPAN',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'A',
  'IMG'
])

/** 只保留文字、链接与站内图片 */
function sanitize(element: Element | null) {
  if (!element) return ''
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || '').replace(/[&<>]/g, char => `&#${char.charCodeAt(0)};`)
    }
    if (!(node instanceof Element) && node.nodeType !== Node.ELEMENT_NODE) return ''
    const item = node as Element
    if (/^(SCRIPT|STYLE|IFRAME|OBJECT)$/.test(item.tagName)) return ''
    const inner = Array.from(item.childNodes, walk).join('')
    if (!SAFE_TAGS.has(item.tagName)) return inner
    const tag = item.tagName.toLowerCase()
    if (tag === 'br') return '<br>'
    const quote = (value: string) => value.replace(/["<>&]/g, char => `&#${char.charCodeAt(0)};`)
    if (tag === 'img') {
      const source = (item.getAttribute('src') || '').replace(/^\/(?!\/)/, `${HOST}/`)
      const url = source.replace(/^\/\//, 'https://')
      return /^https:\/\//.test(url) ? `<img src="${quote(url)}" alt="" loading="lazy">` : ''
    }
    if (tag === 'a') return `<a data-href="${quote(item.getAttribute('href') || '')}">${inner}</a>`
    return `<${tag}>${inner}</${tag}>`
  }
  return Array.from(element.childNodes, walk).join('').trim()
}

export async function fetchChat(id: string): Promise<Chat> {
  const document = await fetchPage(`/pm/conversation/${id}.chii?page=1`)
  const peer = document.querySelector('.pm-chat-title strong a.l')
  const list = document.querySelector('.pm-message-list')
  if (!list) throw new Error(noticeOf(document) || '短信不存在或已被删除')
  return {
    name: textOf(peer),
    username: (peer?.getAttribute('href') || '').replace('/user/', ''),
    messages: Array.from(list.children).flatMap((row, key): Message[] => {
      if (row.classList.contains('pm-thread-label')) {
        return [{ key, type: 'label', isSelf: false, avatar: '', content: textOf(row), time: '' }]
      }
      if (!row.classList.contains('pm-message')) return []
      return [
        {
          key,
          type: 'message',
          isSelf: row.classList.contains('pm-message-self'),
          avatar: backgroundOf(row.querySelector('.avatarNeue')),
          content: sanitize(row.querySelector('.pm-message-body')),
          time: textOf(row.querySelector('.pm-message-info small')).replace(/\s*\/\s*del\s*$/, '')
        }
      ]
    })
  }
}

export const replyChat = (id: string, content: string) =>
  submitPage(`/pm/conversation/${id}.chii?page=1`, { msg_body: content })

export const sendMessage = (userId: number, title: string, content: string) =>
  submitPage(`/pm/compose/${userId}.chii`, { msg_title: title, msg_body: content })

// ---------------------------------------------------------------- 好友与小组

async function visitLink(path: string) {
  const response = await webRequest(path)
  if (!response.ok) throw new Error('操作失败, 请稍后再试')
}

export async function setFriend(userId: number, isFriend: boolean) {
  const action = isFriend ? 'connect' : 'disconnect'
  await visitLink(`/${action}/${userId}?gh=${await getFormhash()}`)
}

export async function setGroupJoined(name: string, isJoined: boolean) {
  const document = await fetchPage(`/group/${name}`)
  const path = document.querySelector('#groupJoinAction a')?.getAttribute('href') || ''
  if (!path.includes(isJoined ? '/join' : '/bye')) throw new Error('请在网页中操作')
  await visitLink(path)
}

// ---------------------------------------------------------------- 用户的各种列表

export type UserListKind = 'blogs' | 'indexes' | 'groups' | 'characters' | 'persons'

const USER_LIST_PATHS: Record<UserListKind, string> = {
  blogs: 'blogs',
  indexes: 'indexes',
  groups: 'groups',
  characters: 'collections/characters',
  persons: 'collections/persons'
}

export const fetchUserList = (kind: UserListKind, username: string, offset: number) =>
  p1<Page<SlimBlog | SlimIndex | SlimGroup | SlimMono>>(
    `/users/${username}/${USER_LIST_PATHS[kind]}`,
    { limit: 30, offset }
  )

export const fetchGroups = (sort: 'members' | 'updated' | 'created', offset: number) =>
  p1<Page<SlimGroup>>('/groups', { sort, limit: 30, offset })

export const fetchGroupMembers = (name: string, offset: number) =>
  p1<Page<{ uid: number; user?: User }>>(`/groups/${encodeURIComponent(name)}/members`, {
    limit: 50,
    offset
  })

export interface SubjectCollect {
  user: User
  interest: Pick<Interest, 'type' | 'rate' | 'comment' | 'tags' | 'updatedAt'> & { id: number }
}

/** 收藏了条目的用户 */
export const fetchCollects = (id: number, mode: 'all' | 'friends', offset: number, limit = 30) =>
  p1<Page<SubjectCollect>>(`/subjects/${id}/collects`, { mode, limit, offset })

// ---------------------------------------------------------------- 角色人物与目录的收藏

export const setCollected = (path: string, isCollected: boolean) =>
  v0(`/${path}/collect`, undefined, { method: isCollected ? 'POST' : 'DELETE' })

export const createIndex = (title: string) =>
  v0<{ id: number }>('/indices', undefined, { method: 'POST' }).then(async index => {
    await v0(`/indices/${index.id}`, undefined, {
      method: 'PUT',
      json: { title, description: '' }
    })
    return index
  })

export const addToIndex = (indexId: number, subjectId: number) =>
  v0(`/indices/${indexId}/subjects`, undefined, {
    method: 'POST',
    json: { subject_id: subjectId, sort: 0, comment: '' }
  })

// ---------------------------------------------------------------- Dollars

export interface Dollar {
  id: string
  name: string
  avatar: string
  text: string
  color: string
}

export async function fetchDollars(): Promise<Dollar[]> {
  const document = await fetchPage('/dollars')
  return Array.from(document.querySelectorAll('#chatList ul li'), (row, index) => ({
    id: row.id || String(index),
    name: textOf(row.querySelector('.icon p')),
    avatar: (row.querySelector('img.avatar')?.getAttribute('src') || '').replace(
      /^\/\//,
      'https://'
    ),
    text: textOf(row.querySelector('.content p')),
    color: row.querySelector('.content')?.getAttribute('style')?.split(':')[1]?.trim() || ''
  }))
}

export async function submitDollar(message: string) {
  const response = await webRequest('/dollars?ajax=1', { form: { message } })
  if (!response.ok) throw new Error('发送失败, 请稍后再试')
}
