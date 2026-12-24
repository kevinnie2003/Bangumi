/** 接口数据结构, 字段名与 next.bgm.tv/p1 一致 */

export type SubjectType = 1 | 2 | 3 | 4 | 6

/** 1 想看 2 看过 3 在看 4 搁置 5 抛弃 */
export type CollectionType = 1 | 2 | 3 | 4 | 5

/** 0 未标记 1 想看 2 看过 3 抛弃 */
export type EpisodeStatus = 0 | 1 | 2 | 3

export interface Avatar {
  small: string
  medium: string
  large: string
}

export interface Images extends Avatar {
  common?: string
  grid?: string
}

export interface Profile {
  id: number
  username: string
  nickname: string
  sign: string
  avatar: Avatar
}

export interface User extends Profile {
  group?: number
  joinedAt?: number
  isFriend?: boolean
}

export interface SimpleUser {
  id: number
  username: string
  nickname: string
}

export interface Rating {
  rank: number
  count: number[]
  score: number
  total: number
}

export interface SlimSubject {
  id: number
  name: string
  nameCN: string
  type: SubjectType
  images?: Images
  info?: string
  rating: Rating
  nsfw?: boolean
  metaTags?: string[]
  platform?: { typeCN: string }
  interest?: { rate: number; type: CollectionType; comment: string; tags: string[] }
}

export interface Interest {
  type: CollectionType
  rate: number
  comment: string
  tags: string[]
  epStatus: number
  volStatus: number
  private: boolean
  /** 秒 */
  updatedAt: number
}

export interface InfoboxItem {
  key: string
  values: { k?: string; v: string }[]
}

export interface Subject extends SlimSubject {
  airtime: { date: string; month: number; weekday: number; year: number }
  collection: Partial<Record<CollectionType, number>>
  eps: number
  volumes: number
  infobox: InfoboxItem[]
  summary: string
  tags: { name: string; count: number }[]
}

export interface Episode {
  id: number
  subjectID: number
  sort: number
  /** 0 本篇 1 SP 2 OP 3 ED 4 PV 5 MAD 6 其他 */
  type: number
  disc: number
  name: string
  nameCN: string
  duration: string
  airdate: string
  comment: number
  desc: string
  subject?: SlimSubject
}

export interface SlimMono {
  id: number
  name: string
  nameCN: string
  info?: string
  images?: Images
  comment: number
}

export interface Mono extends SlimMono {
  infobox: InfoboxItem[]
  summary: string
  collects: number
  collectedAt?: number
}

export interface SubjectCharacter {
  character: SlimMono
  casts: { person: SlimMono; relation: number }[]
  type: number
}

export interface SubjectStaff {
  staff: SlimMono
  positions: { type: { cn: string; jp: string; en: string } }[]
}

export interface SubjectRelation {
  subject: SlimSubject
  relation: { cn: string }
}

export interface Reaction {
  value: number
  users: SimpleUser[]
}

export interface SubjectComment {
  id: number
  user: User
  type: CollectionType
  rate: number
  comment: string
  updatedAt: number
  reactions?: Reaction[]
}

export interface SlimBlog {
  id: number
  user?: User
  uid: number
  title: string
  icon: string
  summary: string
  replies: number
  createdAt: number
}

export interface Blog extends Omit<SlimBlog, 'summary' | 'user'> {
  user: User
  content: string
  tags: string[]
  views: number
}

export interface SlimIndex {
  id: number
  uid: number
  user?: User
  title: string
  total: number
  createdAt: number
  updatedAt: number
}

export interface Index extends SlimIndex {
  desc: string
  replies: number
  collects: number
  collectedAt?: number
}

export interface IndexRelated {
  id: number
  cat: number
  comment: string
  subject?: SlimSubject
  character?: SlimMono
  person?: SlimMono
  episode?: Episode
}

export interface SlimGroup {
  id: number
  name: string
  title: string
  icon: Avatar
  members: number
}

export interface Group extends SlimGroup {
  description: string
  topics: number
  creator?: User
  createdAt: number
  /** 本人的成员信息, 未加入时没有 */
  membership?: { joinedAt: number }
}

export interface Topic {
  id: number
  title: string
  creatorID: number
  creator?: User
  replyCount: number
  createdAt: number
  updatedAt: number
  group?: SlimGroup
  subject?: SlimSubject
}

export interface ReplyBase {
  id: number
  creatorID: number
  creator?: User
  createdAt: number
  content: string
  /** 6 用户删除 7 管理员删除 */
  state: number
  reactions?: Reaction[]
}

export interface Reply extends ReplyBase {
  replies: ReplyBase[]
}

export interface TopicDetail extends Topic {
  replies: Reply[]
}

export interface SubjectHome {
  subject: Subject
  episodes: Episode[]
  characters: SubjectCharacter[]
  staff: SubjectStaff[]
  relations: SubjectRelation[]
  recs: { subject: SlimSubject }[]
  comments: SubjectComment[]
  reviews: { id: number; user: User; entry: SlimBlog }[]
  indexes: SlimIndex[]
  topics: Topic[]
}

export interface RakuenItem {
  type: 'group' | 'subject' | 'episode' | 'character' | 'person'
  id: number
  title?: string
  name?: string
  nameCN?: string
  replyCount?: number
  comment?: number
  updatedAt: number
  creator?: User
  group?: SlimGroup
  subject?: SlimSubject
  episode?: {
    id: number
    sort: number
    type: number
    name: string
    nameCN: string
    comment: number
  }
  images?: Images
}

export interface TimelineItem {
  id: number
  uid: number
  user?: User
  /** 1 日常 2 维基 3 收藏 4 进度 5 状态 6 日志 7 目录 8 人物 9 天窗 */
  cat: number
  type: number
  memo: {
    daily?: { users?: User[]; groups?: SlimGroup[] }
    wiki?: { subject?: SlimSubject }
    subject?: { subject: SlimSubject; comment: string; rate?: number; collectID?: number }[]
    progress?: {
      batch?: {
        epsTotal: string
        epsUpdate?: number
        volsTotal: string
        volsUpdate?: number
        subject: SlimSubject
      }
      single?: { episode: Episode; subject: SlimSubject }
    }
    status?: { sign?: string; tsukkomi?: string; nickname?: { before: string; after: string } }
    blog?: SlimBlog
    index?: SlimIndex
    mono?: { characters: SlimMono[]; persons: SlimMono[] }
  }
  source: { name: string; url?: string }
  replies: number
  createdAt: number
  reactions?: Reaction[]
}

export interface UserDetail extends User {
  bio: string
  site: string
  location: string
  networkServices: { name: string; title: string; url: string; color: string; account: string }[]
  stats: {
    subject: Partial<Record<SubjectType, Partial<Record<CollectionType, number>>>>
    blog: number
    friend: number
    group: number
    index: { create: number }
  }
}

export interface Notice {
  id: number | string
  user: { username: string; nickname: string; avatar: string }
  /** 提醒内容, 标题前后的文字 */
  before: string
  title: string
  after: string
  url: string
  createdAt?: number
  isUnread?: boolean
}

/** 用户收藏的条目 */
export interface Collected {
  subject: {
    id: number
    type: SubjectType
    name: string
    nameCN: string
    cover: string
    date: string
    eps: number
    volumes: number
    score: number
    rank: number
    tags: string[]
  }
  type: CollectionType
  rate: number
  comment: string
  tags: string[]
  /** 看过的话数, -1 表示未知 */
  epStatus: number
  volStatus: number
  private: boolean
  /** 秒 */
  updatedAt: number
}

export interface Page<T> {
  data: T[]
  total?: number
}

/** 讨论的种类: 小组帖、条目讨论、章节、角色、人物、日志 */
export type TopicKind = 'group' | 'subject' | 'ep' | 'character' | 'person' | 'blog'

/** 各种讨论统一后的结构 */
export interface Thread {
  kind: TopicKind
  id: number
  title: string
  /** 一楼 (或介绍) 内容 */
  content: string
  createdAt: number
  author?: User
  replies: Reply[]
  /** 一楼在接口中的回复 ID, 仅帖子有 */
  mainId?: number
  mainReactions?: Reaction[]
  parent?: {
    title: string
    image?: string
    subject?: SlimSubject
    group?: SlimGroup
    blogTags?: string[]
  }
  episode?: Episode
}
