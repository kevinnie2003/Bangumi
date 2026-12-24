/** 用户设置 */
import { computed, effect, signal } from '@preact/signals'
import { persisted } from './store'
import type { SubjectType } from './types'

export type SubjectBlock =
  | 'tags'
  | 'links'
  | 'episodes'
  | 'summary'
  | 'previews'
  | 'infobox'
  | 'rating'
  | 'characters'
  | 'staff'
  | 'pilgrimage'
  | 'relations'
  | 'recs'
  | 'indexes'
  | 'friends'
  | 'reviews'
  | 'topics'
  | 'comments'

export interface Settings {
  theme: 'system' | 'light' | 'dark'
  /** 深色主题使用纯黑背景 */
  isPureBlack: boolean
  /** 点击 LOGO 切换主题 */
  isLogoToggle: boolean
  /** 字号的百分比 */
  fontScale: number
  coverRadius: 'small' | 'medium' | 'large'
  isAvatarRound: boolean
  /** 优先显示原名 */
  isOriginalFirst: boolean
  /** 启动时显示的页面 */
  initialTab: string
  /** 不在底栏显示的页面 */
  hiddenTabs: string[]

  /** 进度页显示的类型 */
  hasBook: boolean
  hasReal: boolean
  hasGame: boolean
  /** 进度页的排列方式 */
  homeSort: 'updated' | 'airing'
  homeLayout: 'list' | 'grid'
  isHomeCompact: boolean
  hasHomeFilter: boolean
  /** 进度页右上角的入口 */
  homeShortcut: string
  /** 已看完放送部分的条目排到后面 */
  isWatchedLast: boolean
  /** 始终显示放送时间 */
  isAirTimeAlways: boolean
  isGridSquare: boolean
  hasGridTitle: boolean
  /** 改为看过时把章节也标为看过 */
  isAutoComplete: boolean
  hasHeat: boolean

  /** 条目页的版块顺序 */
  subjectOrder: SubjectBlock[]
  subjectHidden: SubjectBlock[]
  /** 吐槽中的斜杠换行 */
  isCommentSplit: boolean
  /** 详情中别名提前 */
  isAliasFirst: boolean
  hasCollectCount: boolean

  /** 时光机的展示方式 */
  isGrid: boolean
  gridColumns: 3 | 4 | 5
  /** 收藏列表中吐槽的行数 */
  commentLines: number
  /** 用户页显示站龄 */
  hasUserAge: boolean

  /** 帖子内自动显示图片 */
  hasTopicImages: boolean
  /** 显示贴贴 */
  hasReactions: boolean
  /** 隐藏评分 */
  isScoreHidden: boolean
  /** 隐藏标记为敏感内容的条目 */
  isNsfwHidden: boolean
  /** 隐藏使用默认头像的用户 */
  isDefaultAvatarHidden: boolean

  /** 发现页的菜单, 按顺序 */
  menu: string[]
  menuColumns: 4 | 5
  hasToday: boolean
  /** 发现页显示的热门类型 */
  trendingTypes: SubjectType[]

  /** 百度翻译开放平台的账号 */
  baiduAppId: string
  baiduKey: string
}

export const SUBJECT_BLOCKS: { key: SubjectBlock; label: string }[] = [
  { key: 'tags', label: '标签' },
  { key: 'links', label: '播放与跳转' },
  { key: 'episodes', label: '章节与进度' },
  { key: 'summary', label: '简介' },
  { key: 'previews', label: '预览图' },
  { key: 'infobox', label: '详情' },
  { key: 'rating', label: '评分' },
  { key: 'characters', label: '角色' },
  { key: 'staff', label: '制作人员' },
  { key: 'pilgrimage', label: '圣地巡礼' },
  { key: 'relations', label: '关联' },
  { key: 'recs', label: '猜你喜欢' },
  { key: 'indexes', label: '收录目录' },
  { key: 'friends', label: '好友的收藏' },
  { key: 'reviews', label: '评论' },
  { key: 'topics', label: '讨论版' },
  { key: 'comments', label: '吐槽' }
]

export const DEFAULTS: Settings = {
  theme: 'system',
  isPureBlack: true,
  isLogoToggle: false,
  fontScale: 100,
  coverRadius: 'medium',
  isAvatarRound: false,
  isOriginalFirst: false,
  initialTab: 'home',
  hiddenTabs: [],
  hasBook: true,
  hasReal: true,
  hasGame: true,
  homeSort: 'updated',
  homeLayout: 'list',
  isHomeCompact: false,
  hasHomeFilter: true,
  homeShortcut: 'calendar',
  isWatchedLast: false,
  isAirTimeAlways: false,
  isGridSquare: false,
  hasGridTitle: true,
  isAutoComplete: false,
  hasHeat: true,
  subjectOrder: SUBJECT_BLOCKS.map(({ key }) => key),
  subjectHidden: [],
  isCommentSplit: false,
  isAliasFirst: false,
  hasCollectCount: true,
  isGrid: false,
  gridColumns: 4,
  commentLines: 3,
  hasUserAge: false,
  hasTopicImages: true,
  hasReactions: true,
  isScoreHidden: false,
  isNsfwHidden: false,
  isDefaultAvatarHidden: false,
  menu: [
    'browse',
    'rank',
    'calendar',
    'season',
    'search',
    'tags',
    'indexes',
    'recommend',
    'series',
    'more'
  ],
  menuColumns: 5,
  hasToday: true,
  trendingTypes: [2, 1, 4, 3, 6],
  baiduAppId: '',
  baiduKey: ''
}

export const settings = persisted<Settings>('settings', DEFAULTS)

export const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
  settings.value = { ...settings.value, [key]: value }
}

/** 版块顺序, 含之后新增的版块 */
export const subjectBlocks = computed(() => {
  const { subjectOrder } = settings.value
  const known = subjectOrder.filter(key => SUBJECT_BLOCKS.some(item => item.key === key))
  const added = SUBJECT_BLOCKS.map(({ key }) => key).filter(key => !known.includes(key))
  return [...known, ...added]
})

const query = window.matchMedia('(prefers-color-scheme: dark)')
const isSystemDark = signal(query.matches)
query.addEventListener('change', event => (isSystemDark.value = event.matches))

export const isDark = computed(() => {
  const { theme } = settings.value
  return theme === 'system' ? isSystemDark.value : theme === 'dark'
})

const RADIUS = { small: '4px', medium: '8px', large: '14px' }

effect(() => {
  const { isPureBlack, fontScale, coverRadius, isAvatarRound } = settings.value
  const { dataset, style } = document.documentElement
  dataset.theme = isDark.value ? 'dark' : 'light'
  dataset.black = String(isPureBlack)
  style.setProperty('-webkit-text-size-adjust', `${fontScale}%`)
  style.setProperty('text-size-adjust', `${fontScale}%`)
  style.setProperty('--cover-radius', RADIUS[coverRadius])
  style.setProperty('--avatar-radius', isAvatarRound ? '50%' : '8px')
  const color = isDark.value ? (isPureBlack ? '#000000' : '#161618') : '#ffffff'
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
    meta.setAttribute('content', color)
  })
})
