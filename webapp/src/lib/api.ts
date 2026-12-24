/** Bangumi 接口 */
import { direct, ensureOk, HttpError, proxied, type RequestOptions } from './http'
import {
  API,
  formhashOf,
  getFormhash,
  resetFormhash,
  getToken,
  HOST,
  me,
  NEXT,
  renewToken,
  webRequest
} from './session'
import type {
  Blog,
  Collected,
  CollectionType,
  Episode,
  EpisodeStatus,
  Group,
  Index,
  IndexRelated,
  InfoboxItem,
  Interest,
  Mono,
  Notice,
  Page,
  RakuenItem,
  Reaction,
  Reply,
  ReplyBase,
  SlimIndex,
  SlimMono,
  SlimSubject,
  SubjectCharacter,
  SubjectComment,
  SubjectHome,
  SubjectStaff,
  SubjectType,
  Thread,
  TimelineItem,
  Topic,
  TopicDetail,
  TopicKind,
  User,
  UserDetail
} from './types'

type Query = Record<string, string | number | boolean | string[] | undefined>

const withQuery = (path: string, query: Query = {}) => {
  const params = new URLSearchParams()
  Object.entries(query).forEach(([key, value]) => {
    if (value === undefined || value === '') return
    ;(Array.isArray(value) ? value : [value]).forEach(item => params.append(key, String(item)))
  })
  const search = params.toString()
  return search ? `${path}?${search}` : path
}

interface CallOptions extends RequestOptions {
  json?: unknown
}

type Transport = (url: string, options: RequestOptions) => Promise<Response>

async function call<T>(send: Transport, url: string, { json, ...options }: CallOptions = {}) {
  const request = (token: string) =>
    send(url, {
      ...options,
      headers: {
        ...(json !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...options.headers
      },
      body: json === undefined ? options.body : JSON.stringify(json)
    })

  const token = await getToken()
  let response = await request(token)
  if (response.status === 401 && token) {
    const renewed = await renewToken().catch(() => '')
    // 读取公开内容时, 登录失效不影响浏览
    if (renewed || !options.method || options.method === 'GET') response = await request(renewed)
  }
  const text = await (await ensureOk(response, url)).text()
  return (text ? JSON.parse(text) : null) as T
}

/** next.bgm.tv 不允许跨域, 经 Worker 转发 */
export const p1 = <T>(path: string, query?: Query, options?: CallOptions) =>
  call<T>(proxied, withQuery(`${NEXT}/p1${path}`, query), options)

export const v0 = <T>(path: string, query?: Query, options?: CallOptions) =>
  call<T>(direct, withQuery(`${API}/v0${path}`, query), options)

const HEDGE_DELAY = 2500

const UNSTABLE_DURATION = 60 * 1000

/** v0 不稳定期间, 读取直接改用 p1 */
let unstableUntil = 0

const isUnavailable = (error: unknown) =>
  !(error instanceof HttpError) || error.status === 0 || error.status === 429 || error.status >= 500

/** 首选接口没有及时响应时, 同时请求备用接口, 使用先返回的结果 */
async function hedge<T>(primary: () => Promise<T>, secondary: () => Promise<T>): Promise<T> {
  if (Date.now() < unstableUntil) return secondary().catch(primary)
  const first = primary()
  const timeout = new Promise<'slow'>(resolve => setTimeout(() => resolve('slow'), HEDGE_DELAY))
  try {
    const result = await Promise.race([first, timeout])
    if (result !== 'slow') return result
  } catch (error) {
    if (!isUnavailable(error)) throw error
  }
  unstableUntil = Date.now() + UNSTABLE_DURATION
  return Promise.any([first, secondary()]).catch((error: AggregateError) => {
    throw error.errors[1]
  })
}

/** v0 的列表接口在越界时返回 400 */
const emptyWhenOverflow = <T>(error: unknown): Page<T> => {
  if (error instanceof HttpError && error.status === 400) return { data: [], total: 0 }
  throw error
}

// ---------------------------------------------------------------- 条目

export const fetchSubject = (id: number) => p1<SubjectHome>(`/subjects/${id}/home`)

export const fetchEpisodes = async (id: number) => {
  const limit = 1000
  return (await p1<Page<Episode>>(`/subjects/${id}/episodes`, { limit })).data
}

export const fetchSubjectComments = (
  id: number,
  offset: number,
  type?: CollectionType,
  limit = 30
) => p1<Page<SubjectComment>>(`/subjects/${id}/comments`, { limit, offset, type })

export const fetchSubjectCharacters = (id: number, offset: number) =>
  p1<Page<SubjectCharacter>>(`/subjects/${id}/characters`, { limit: 50, offset })

export const fetchSubjectStaff = (id: number, offset: number) =>
  p1<Page<SubjectStaff>>(`/subjects/${id}/staffs/persons`, { limit: 50, offset })

export const fetchSubjectTopics = (id: number, offset: number) =>
  p1<Page<Topic>>(`/subjects/${id}/topics`, { limit: 30, offset })

export const fetchSubjectReviews = (id: number, offset: number) =>
  p1<Page<SubjectHome['reviews'][number]>>(`/subjects/${id}/reviews`, { limit: 20, offset })

export const fetchTrending = (type: SubjectType, limit = 20, offset = 0) =>
  p1<Page<{ subject: SlimSubject; count: number }>>('/trending/subjects', { type, limit, offset })

export type Calendar = Record<string, { subject: SlimSubject; watchers: number }[]>

export const fetchCalendar = () => p1<Calendar>('/calendar')

export interface BrowseQuery {
  type: SubjectType
  sort: 'rank' | 'trends' | 'collects' | 'date' | 'title'
  page: number
  cat?: number
  year?: number
  month?: number
  tags?: string[]
  tagsCat?: 'meta' | 'subject'
}

export const browseSubjects = (query: BrowseQuery) =>
  p1<Page<SlimSubject>>('/subjects', query as unknown as Query)

export const searchSubjects = (
  keyword: string,
  type: SubjectType | 0,
  sort: string,
  offset: number
) =>
  p1<Page<SlimSubject>>(
    '/search/subjects',
    { limit: 20, offset },
    {
      method: 'POST',
      json: { keyword, sort, filter: type ? { type: [type] } : {} }
    }
  )

export const searchMonos = (kind: 'characters' | 'persons', keyword: string, offset: number) =>
  p1<Page<SlimMono>>(
    `/search/${kind}`,
    { limit: 20, offset },
    { method: 'POST', json: { keyword } }
  )

// ---------------------------------------------------------------- 收藏与进度

interface V0Collection {
  updated_at: string
  comment: string | null
  tags: string[]
  type: CollectionType
  rate: number
  ep_status: number
  vol_status: number
  private: boolean
  subject_id: number
  subject_type: SubjectType
  subject?: {
    id: number
    type: SubjectType
    name: string
    name_cn: string
    images?: { common: string; medium: string; large: string }
    date?: string
    eps: number
    volumes: number
    score: number
    rank: number
    tags: { name: string }[]
  }
}

const toCollected = (item: V0Collection): Collected => ({
  subject: {
    id: item.subject_id,
    type: item.subject_type,
    name: item.subject?.name || '',
    nameCN: item.subject?.name_cn || '',
    cover: item.subject?.images?.common || '',
    date: item.subject?.date || '',
    eps: item.subject?.eps || 0,
    volumes: item.subject?.volumes || 0,
    score: item.subject?.score || 0,
    rank: item.subject?.rank || 0,
    tags: item.subject?.tags?.map(tag => tag.name) || []
  },
  type: item.type,
  rate: item.rate,
  comment: item.comment || '',
  tags: item.tags || [],
  epStatus: item.ep_status,
  volStatus: item.vol_status,
  private: item.private,
  updatedAt: Math.floor(new Date(item.updated_at).getTime() / 1000)
})

export const COLLECTIONS_LIMIT = 50

type CollectedSubject = SlimSubject & {
  interest: Pick<Interest, 'type' | 'rate' | 'comment' | 'tags' | 'updatedAt'>
}

/** p1 的列表不含进度, 以 -1 表示未知 */
const UNKNOWN = -1

const fetchCollectionsP1 = async (
  username: string,
  subjectType: SubjectType,
  type: CollectionType,
  offset: number
): Promise<Page<Collected>> => {
  const { data, total } = await p1<Page<CollectedSubject>>(
    `/users/${username}/collections/subjects`,
    {
      subjectType,
      type,
      limit: COLLECTIONS_LIMIT,
      offset
    }
  )
  return {
    total,
    data: data.map(({ interest, ...subject }) => ({
      subject: {
        id: subject.id,
        type: subject.type,
        name: subject.name,
        nameCN: subject.nameCN,
        cover: subject.images?.common || '',
        date: '',
        eps: Number(subject.info?.match(/(\d+)话/)?.[1]) || 0,
        volumes: 0,
        score: subject.rating.score,
        rank: subject.rating.rank,
        tags: subject.metaTags || []
      },
      ...interest,
      epStatus: UNKNOWN,
      volStatus: UNKNOWN,
      private: false
    }))
  }
}

export const fetchCollections = (
  username: string,
  subjectType: SubjectType,
  type: CollectionType,
  offset = 0
) =>
  hedge(
    () => fetchCollectionsV0(username, subjectType, type, offset),
    () => fetchCollectionsP1(username, subjectType, type, offset)
  )

const fetchCollectionsV0 = async (
  username: string,
  subjectType: SubjectType,
  type: CollectionType,
  offset: number
): Promise<Page<Collected>> => {
  const { data, total } = await v0<Page<V0Collection>>(`/users/${username}/collections`, {
    subject_type: subjectType,
    type,
    limit: COLLECTIONS_LIMIT,
    offset
  }).catch(error => emptyWhenOverflow<V0Collection>(error))
  return { data: data.map(toCollected), total }
}

/** 全部收藏, 用于按评分等条件在本地排序与筛选 */
export async function fetchAllCollections(
  username: string,
  subjectType: SubjectType,
  type: CollectionType
) {
  const first = await fetchCollections(username, subjectType, type)
  const offsets: number[] = []
  for (let offset = COLLECTIONS_LIMIT; offset < (first.total || 0); offset += COLLECTIONS_LIMIT) {
    offsets.push(offset)
  }
  const list = [...first.data]
  while (offsets.length) {
    const pages = await Promise.all(
      offsets.splice(0, 5).map(offset => fetchCollections(username, subjectType, type, offset))
    )
    pages.forEach(page => list.push(...page.data))
  }
  return list
}

/** 本人对条目的收藏, 未收藏时为 null */
export const fetchInterest = async (id: number): Promise<Interest | null> => {
  const { value: user } = me
  if (!user) return null
  return hedge(
    () => fetchInterestV0(user.username, id),
    async () =>
      (await p1<SlimSubject & { interest?: Interest }>(`/subjects/${id}`)).interest || null
  )
}

const fetchInterestV0 = async (username: string, id: number): Promise<Interest | null> => {
  try {
    const data = await v0<V0Collection>(`/users/${username}/collections/${id}`)
    const {
      type,
      rate,
      comment,
      tags,
      epStatus,
      volStatus,
      private: isPrivate,
      updatedAt
    } = toCollected(data)
    return { type, rate, comment, tags, epStatus, volStatus, private: isPrivate, updatedAt }
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null
    throw error
  }
}

export interface InterestInput {
  type?: CollectionType
  rate?: number
  comment?: string
  tags?: string[]
  private?: boolean
  ep_status?: number
  vol_status?: number
}

export const saveInterest = (id: number, input: InterestInput) =>
  v0(`/users/-/collections/${id}`, undefined, { method: 'POST', json: input })

/** 书籍的话数与卷数进度 */
export const saveBookProgress = (
  id: number,
  input: Pick<InterestInput, 'ep_status' | 'vol_status'>
) => v0(`/users/-/collections/${id}`, undefined, { method: 'PATCH', json: input })

export async function removeInterest(id: number) {
  const response = await webRequest(`/subject/${id}/remove?gh=${await getFormhash()}`, {
    headers: { Referer: `${HOST}/subject/${id}` }
  })
  if (!response.ok) throw new HttpError(response.status, '', `${HOST}/subject/${id}/remove`)
}

interface V0Episode {
  id: number
  type: number
  name: string
  name_cn: string
  sort: number
  disc: number
  airdate: string
  comment: number
  duration: string
  desc: string
}

export interface MarkedEpisode {
  episode: Episode
  status: EpisodeStatus
}

/** 条目的章节与本人的观看状态 */
export const fetchMarkedEpisodes = (id: number) =>
  hedge(
    () => fetchMarkedEpisodesV0(id),
    () => fetchMarkedEpisodesP1(id)
  )

const fetchMarkedEpisodesP1 = async (id: number): Promise<MarkedEpisode[]> =>
  (
    await p1<Page<Episode & { collection?: { status: EpisodeStatus } }>>(
      `/subjects/${id}/episodes`,
      {
        limit: 1000
      }
    )
  ).data.map(({ collection, ...episode }) => ({ episode, status: collection?.status || 0 }))

const fetchMarkedEpisodesV0 = async (id: number): Promise<MarkedEpisode[]> => {
  const list: MarkedEpisode[] = []
  const limit = 1000
  for (let offset = 0; ; offset += limit) {
    const { data, total = 0 } = await v0<Page<{ episode: V0Episode; type: EpisodeStatus }>>(
      `/users/-/collections/${id}/episodes`,
      { limit, offset }
    )
    data?.forEach(({ episode, type }) =>
      list.push({
        status: type,
        episode: {
          id: episode.id,
          subjectID: id,
          sort: episode.sort,
          type: episode.type,
          disc: episode.disc,
          name: episode.name,
          nameCN: episode.name_cn,
          duration: episode.duration,
          airdate: episode.airdate,
          comment: episode.comment,
          desc: episode.desc
        }
      })
    )
    if (offset + limit >= total) return list
  }
}

export const saveEpisodes = (id: number, episodeIds: number[], status: EpisodeStatus) =>
  v0(`/users/-/collections/${id}/episodes`, undefined, {
    method: 'PATCH',
    json: { episode_id: episodeIds, type: status }
  })

// ---------------------------------------------------------------- 角色与人物

export type MonoKind = 'character' | 'person'

export const fetchMono = (kind: MonoKind, id: number) => p1<Mono>(`/${kind}s/${id}`)

export interface CharacterCast {
  subject: SlimSubject
  casts: { person: SlimMono }[]
  type: number
}

export const fetchCharacterCasts = (id: number, offset = 0) =>
  p1<Page<CharacterCast>>(`/characters/${id}/casts`, { limit: 30, offset })

export interface PersonWork {
  subject: SlimSubject
  positions: { type: { cn: string } }[]
}

export const fetchPersonWorks = (id: number, offset = 0) =>
  p1<Page<PersonWork>>(`/persons/${id}/works`, { limit: 30, offset })

export interface PersonCast {
  character: SlimMono
  relations: { subject: SlimSubject; type: number }[]
}

export const fetchPersonCasts = (id: number, offset = 0) =>
  p1<Page<PersonCast>>(`/persons/${id}/casts`, { limit: 30, offset })

// ---------------------------------------------------------------- 超展开

export type RakuenType =
  | 'all'
  | 'group'
  | 'my_group'
  | 'subject'
  | 'episode'
  | 'character'
  | 'person'

export const fetchRakuen = (type: RakuenType) =>
  p1<Page<RakuenItem>>('/rakuen/topics', { type, limit: 100 })

/** 热门的条目讨论 */
export const fetchHotTopics = (offset: number) =>
  p1<Page<Topic>>('/trending/subjects/topics', { limit: 30, offset })

export type GroupTopicMode = 'all' | 'joined' | 'created' | 'replied'

export const fetchGroupTopics = (mode: GroupTopicMode, offset: number) =>
  p1<Page<Topic>>('/groups/-/topics', { mode, limit: 30, offset })

export const fetchGroup = (name: string) => p1<Group>(`/groups/${encodeURIComponent(name)}`)

export const fetchTopicsOfGroup = (name: string, offset: number) =>
  p1<Page<Topic>>(`/groups/${encodeURIComponent(name)}/topics`, { limit: 30, offset })

interface CommentBase {
  id: number
  creatorID: number
  createdAt: number
  content: string
  state: number
  user?: User
  reactions?: Reaction[]
}

type Comment = CommentBase & { replies: CommentBase[] }

const toReplyBase = ({ user, ...comment }: CommentBase): ReplyBase => ({
  ...comment,
  creator: user
})

export const toReplies = (list: Comment[]): Reply[] =>
  (list || []).map(item => ({
    ...toReplyBase(item),
    replies: (item.replies || []).map(toReplyBase)
  }))

const infoText = (infobox: InfoboxItem[]) =>
  infobox
    .map(
      ({ key, values }) => `${key}: ${values.map(({ k, v }) => (k ? `${k} ${v}` : v)).join('、')}`
    )
    .join('\n')

/** 帖子、章节讨论、角色人物讨论、日志统一为同一结构 */
export async function fetchThread(kind: TopicKind, id: number): Promise<Thread> {
  if (kind === 'group' || kind === 'subject') {
    const topic = await p1<TopicDetail>(`/${kind}s/-/topics/${id}`)
    const [main, ...replies] = topic.replies
    const { group, subject } = topic
    return {
      kind,
      id,
      title: topic.title,
      content: main?.content || '',
      createdAt: topic.createdAt,
      author: topic.creator || main?.creator,
      replies,
      mainId: main?.id,
      mainReactions: main?.reactions,
      parent: group
        ? { title: group.title, image: group.icon.medium, group }
        : subject
        ? { title: subject.nameCN || subject.name, image: subject.images?.medium, subject }
        : undefined
    }
  }

  if (kind === 'blog') {
    const [blog, comments] = await Promise.all([
      p1<Blog>(`/blogs/${id}`),
      p1<Comment[]>(`/blogs/${id}/comments`)
    ])
    return {
      kind,
      id,
      title: blog.title,
      content: blog.content,
      createdAt: blog.createdAt,
      author: blog.user,
      replies: toReplies(comments),
      parent: { title: '日志', blogTags: blog.tags }
    }
  }

  if (kind === 'ep') {
    const [episode, comments] = await Promise.all([
      p1<Episode>(`/episodes/${id}`),
      p1<Comment[]>(`/episodes/${id}/comments`)
    ])
    const { subject } = episode
    return {
      kind,
      id,
      title: `${episodeLabel(episode)} ${episode.nameCN || episode.name}`.trim(),
      content: episode.desc,
      createdAt: 0,
      replies: toReplies(comments),
      episode,
      parent: subject && {
        title: subject.nameCN || subject.name,
        image: subject.images?.medium,
        subject
      }
    }
  }

  const [mono, comments] = await Promise.all([
    fetchMono(kind, id),
    p1<Comment[]>(`/${kind}s/${id}/comments`)
  ])
  return {
    kind,
    id,
    title: mono.nameCN || mono.name,
    content: mono.summary || infoText(mono.infobox),
    createdAt: 0,
    replies: toReplies(comments),
    parent: { title: kind === 'character' ? '角色' : '人物', image: mono.images?.medium }
  }
}

const EPISODE_PREFIX = ['ep', 'SP', 'OP', 'ED', 'PV', 'MAD', '其他']

export const episodeLabel = ({ type, sort }: { type: number; sort: number }) =>
  `${EPISODE_PREFIX[type] || 'ep'}.${sort}`

const REPLY_PATH: Record<TopicKind, string> = {
  group: 'group/topic',
  subject: 'subject/topic',
  ep: 'subject/ep',
  character: 'character',
  person: 'person',
  blog: 'blog/entry'
}

/** 提交网页表单, 校验码失效时更新后重试一次 */
interface SubmitResult {
  status?: string
  message?: string
}

/**
 * 提交网页表单
 * 仅在服务器明确拒绝时更换校验码重试一次; 结果不明时内容可能已提交, 不重试
 */
async function submit(send: (formhash: string) => Promise<Response>) {
  const attempt = async (formhash: string): Promise<SubmitResult> => {
    const response = await send(formhash)
    const text = response.ok ? await response.text() : ''
    try {
      return JSON.parse(text)
    } catch {
      resetFormhash()
      throw new Error('没有收到提交结果, 请刷新确认后再试')
    }
  }
  let result = await attempt(await getFormhash())
  if (result.status !== 'ok') {
    resetFormhash()
    result = await attempt(await getFormhash())
  }
  if (result.status !== 'ok') throw new Error(result.message || '提交失败, 请稍后再试')
}

const ACCEPT_JSON = { Accept: 'application/json, text/javascript, */*; q=0.01' }

export const submitForm = (path: string, form: Record<string, string | number>) =>
  submit(formhash =>
    webRequest(path, { form: { ...form, formhash, submit: 'submit' }, headers: ACCEPT_JSON })
  )

export interface ReplyTarget {
  /** 所在楼层的回复 */
  floor: ReplyBase
  /** 被回复的内容, 回复楼层本身时与 floor 相同 */
  reply: ReplyBase
}

/** 引用楼中楼时去掉原文中的引用, 过长的截断 */
const quote = ({ creator, content }: ReplyBase) => {
  const text = content.replace(/\[quote\][\s\S]*?\[\/quote\]/g, '').trim()
  const short = text.length > 100 ? `${text.slice(0, 100)}...` : text
  return `[quote][b]${creator?.nickname || ''}[/b] 说: ${short}[/quote]\n`
}

export const submitReply = (kind: TopicKind, id: number, content: string, target?: ReplyTarget) =>
  submitForm(`/${REPLY_PATH[kind]}/${id}/new_reply?ajax=1`, {
    content:
      target && target.reply.id !== target.floor.id ? quote(target.reply) + content : content,
    related_photo: 0,
    lastview: Math.floor(Date.now() / 1000),
    ...(target && {
      topic_id: id,
      related: target.floor.id,
      sub_reply_uid: target.reply.creatorID,
      post_uid: target.floor.creatorID
    })
  })

export type LikeKind = 'group' | 'subject' | 'ep' | 'comment' | 'say'

const LIKE_TYPE: Record<LikeKind, number> = { group: 8, subject: 10, ep: 11, comment: 40, say: 50 }

/** 贴贴, 对已选中的表情再次提交为取消 */
export const submitLike = (kind: LikeKind, mainId: number, id: number, value: number) =>
  submit(formhash =>
    webRequest(
      `/like?type=${LIKE_TYPE[kind]}&main_id=${mainId}&id=${id}&value=${value}&gh=${formhash}&ajax=1`,
      { headers: ACCEPT_JSON }
    )
  )

// ---------------------------------------------------------------- 时间胶囊

export interface TimelineQuery {
  mode?: 'all' | 'friends'
  cat?: number
  type?: number
  until?: number
}

export const fetchTimeline = (query: TimelineQuery) =>
  p1<TimelineItem[]>('/timeline', { limit: 20, ...query })

export const fetchUserTimeline = (username: string, query: Omit<TimelineQuery, 'mode'>) =>
  p1<TimelineItem[]>(`/users/${username}/timeline`, { limit: 20, ...query })

/** 单条动态, 接口只能按时间线位置取得 */
export const fetchSay = async (username: string, id: number) =>
  (await p1<TimelineItem[]>(`/users/${username}/timeline`, { limit: 1, until: id + 1 })).find(
    item => item.id === id
  ) || null

export const fetchSayReplies = async (id: number) =>
  toReplies(await p1<Comment[]>(`/timeline/${id}/replies`))

export const submitSay = (content: string) =>
  submitForm('/update/user/say?ajax=1', { say_input: content })

export const submitSayReply = (id: number, content: string) =>
  submitForm(`/timeline/${id}/new_reply?ajax=1`, { content })

// ---------------------------------------------------------------- 用户

export const fetchUser = (username: string) => p1<UserDetail>(`/users/${username}`)

export const fetchFriends = (username: string, offset: number) =>
  p1<Page<User>>(`/users/${username}/friends`, { limit: 50, offset })

// ---------------------------------------------------------------- 目录

export const fetchIndexes = (order: 'latest' | 'hot', offset: number) =>
  p1<Page<SlimIndex>>('/indexes', { order, limit: 30, offset })

export const fetchIndex = (id: number) => p1<Index>(`/indexes/${id}`)

export const fetchIndexRelated = (id: number, offset: number) =>
  p1<Page<IndexRelated>>(`/indexes/${id}/related`, { limit: 50, offset })

// ---------------------------------------------------------------- 提醒

/** 电波提醒 */
export async function fetchNotices(): Promise<Notice[]> {
  const html = await (await webRequest('/notify/all')).text()
  if (!formhashOf(html)) throw new Error('网页登录已过期, 请重新登录')
  const document = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(document.querySelectorAll('#comment_list .tml_item'), (row, index) => {
    const link = row.querySelector<HTMLAnchorElement>('a.nt_link')
    const author = row.querySelector<HTMLAnchorElement>('a.l')
    const title = link?.textContent?.trim() || ''
    const content = row.querySelector('.reply_content')?.textContent?.trim() || ''
    const [before = '', after = ''] = title ? content.split(title) : [content]
    const style = row.querySelector('.avatarNeue')?.getAttribute('style') || ''
    return {
      id: row.id || index,
      user: {
        username: author?.getAttribute('href')?.split('/user/')[1] || '',
        nickname: author?.textContent?.trim() || '',
        avatar: (style.match(/url\(['"]?([^'")]+)/)?.[1] || '').replace(/^\/\//, 'https://')
      },
      before: before.trim(),
      title,
      after: after.trim(),
      url: link?.getAttribute('href') || ''
    }
  })
}

export async function fetchUnreadCount() {
  const response = await webRequest('/json/notify')
  const data = await response.json().catch(() => ({}))
  return {
    count: Number(data.notify_count) || 0,
    clearPath: String(data.notify_ignore_url || '')
  }
}

export const clearNotices = (path: string) => webRequest(path)
