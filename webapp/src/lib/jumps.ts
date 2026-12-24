/** 用条目名称在其他站点搜索 */
import { persisted } from './store'
import type { SubjectType } from './types'

export interface Jump {
  id: string
  title: string
  /** 可用 [CN] 中文名、[JP] 原名、[ID] 条目 ID */
  url: string
  types: SubjectType[]
  isCustom?: boolean
}

export const PRESETS: Jump[] = [
  {
    id: 'bilibili-bangumi',
    title: '哔哩哔哩番剧',
    url: 'https://search.bilibili.com/bangumi?keyword=[CN]',
    types: [2]
  },
  {
    id: 'acfun',
    title: 'AcFun 番剧',
    url: 'https://www.acfun.cn/search?type=bgm&keyword=[CN]',
    types: [2]
  },
  {
    id: 'bilibili',
    title: '哔哩哔哩',
    url: 'https://search.bilibili.com/all?keyword=[CN]',
    types: [2, 3, 4, 6]
  },
  { id: 'qq-video', title: '腾讯视频', url: 'https://v.qq.com/x/search/?q=[CN]', types: [2, 6] },
  { id: 'iqiyi', title: '爱奇艺', url: 'https://so.iqiyi.com/so/q_[CN]', types: [2, 6] },
  {
    id: 'bilibili-manga',
    title: '哔哩哔哩漫画',
    url: 'https://manga.bilibili.com/search?keyword=[CN]',
    types: [1]
  },
  {
    id: 'bookwalker',
    title: 'BOOK☆WALKER',
    url: 'https://bookwalker.jp/search/?word=[JP]',
    types: [1]
  },
  {
    id: 'netease-music',
    title: '网易云音乐',
    url: 'https://music.163.com/#/search/m/?s=[JP]&type=10',
    types: [3]
  },
  {
    id: 'qq-music',
    title: 'QQ 音乐',
    url: 'https://y.qq.com/n/ryqq/search?w=[JP]&t=album',
    types: [3]
  },
  {
    id: 'apple-music',
    title: 'Apple Music',
    url: 'https://music.apple.com/cn/search?term=[JP]',
    types: [3]
  },
  {
    id: 'steam',
    title: 'Steam',
    url: 'https://store.steampowered.com/search/?term=[CN]',
    types: [4]
  },
  { id: 'psnine', title: 'PSNINE', url: 'https://psnine.com/psngame?title=[CN]', types: [4] },
  { id: 'gcores', title: '机核', url: 'https://www.gcores.com/search?keyword=[CN]', types: [4] },
  { id: 'vndb', title: 'VNDB', url: 'https://vndb.org/v?sq=[JP]', types: [4] },
  {
    id: 'moegirl',
    title: '萌娘百科',
    url: 'https://zh.moegirl.org.cn/index.php?search=[CN]',
    types: [1, 2, 3, 4]
  },
  {
    id: 'wikipedia',
    title: '维基百科',
    url: 'https://zh.wikipedia.org/w/index.php?search=[CN]',
    types: [1, 2, 3, 4, 6]
  },
  {
    id: 'douban',
    title: '豆瓣',
    url: 'https://www.douban.com/search?q=[CN]',
    types: [1, 2, 3, 4, 6]
  },
  {
    id: 'youtube',
    title: 'YouTube',
    url: 'https://www.youtube.com/results?search_query=[JP]',
    types: [2, 3, 4, 6]
  },
  {
    id: 'google',
    title: 'Google',
    url: 'https://www.google.com/search?q=[CN]',
    types: [1, 2, 3, 4, 6]
  }
]

export const jumpConfig = persisted<{ hidden: string[]; custom: Jump[] }>('jumps', {
  hidden: ['iqiyi', 'psnine', 'vndb', 'youtube', 'google'],
  custom: []
})

export const jumpsOf = (type: SubjectType) =>
  [...jumpConfig.value.custom, ...PRESETS].filter(
    ({ id, types }) => types.includes(type) && !jumpConfig.value.hidden.includes(id)
  )

export interface JumpTarget {
  id: number
  type: SubjectType
  name: string
  nameCN: string
}

export const resolveJump = ({ url }: Jump, { id, name, nameCN }: JumpTarget) =>
  url
    .replaceAll('[CN]', encodeURIComponent(nameCN || name))
    .replaceAll('[JP]', encodeURIComponent(name || nameCN))
    .replaceAll('[ID]', String(id))
