/** 发现页与进度页可用的入口 */
import { push } from '../lib/router'
import { me } from '../lib/session'
import type { IconName } from '../ui/icon'

export interface MenuEntry {
  key: string
  label: string
  icon: IconName
  open: () => void
}

const season = () => {
  const date = new Date()
  return { year: date.getFullYear(), month: Math.floor(date.getMonth() / 3) * 3 + 1 }
}

/** 需要登录的页面 */
const own = (open: (username: string) => void) => () =>
  me.value ? open(me.value.username) : push('Login')

export const MENU: MenuEntry[] = [
  { key: 'browse', label: '找条目', icon: 'filter', open: () => push('Browse', {}) },
  { key: 'rank', label: '排行榜', icon: 'chart', open: () => push('Rank', { type: 2 }) },
  { key: 'calendar', label: '每日放送', icon: 'calendar', open: () => push('Calendar') },
  {
    key: 'season',
    label: '新番',
    icon: 'star-outline',
    open: () => push('Rank', { type: 2, sort: 'collects', title: '新番', ...season() })
  },
  { key: 'search', label: '搜索', icon: 'search', open: () => push('Search', {}) },
  { key: 'tags', label: '标签', icon: 'tag', open: () => push('Tags') },
  { key: 'indexes', label: '目录', icon: 'folder', open: () => push('Indexes') },
  {
    key: 'recommend',
    label: '猜你喜欢',
    icon: 'sparkle',
    open: own(() => push('Recommend'))
  },
  { key: 'series', label: '关联系列', icon: 'series', open: own(() => push('Series')) },
  {
    key: 'trending',
    label: '热门',
    icon: 'heart-outline',
    open: () => push('Rank', { type: 2, sort: 'trends', title: '热门' })
  },
  { key: 'blogs', label: '日志', icon: 'book', open: () => push('Blogs') },
  { key: 'news', label: '资讯', icon: 'news', open: () => push('News') },
  { key: 'groups', label: '小组', icon: 'group', open: () => push('Groups') },
  { key: 'dollars', label: 'Dollars', icon: 'message', open: own(() => push('Dollars')) },
  { key: 'messages', label: '短信', icon: 'mail', open: own(() => push('Messages')) },
  {
    key: 'friends',
    label: '好友',
    icon: 'account',
    open: own(username => push('Friends', { username }))
  },
  { key: 'bookmarks', label: '帖子收藏', icon: 'bookmark-outline', open: () => push('Bookmarks') },
  { key: 'wall', label: '照片墙', icon: 'photo', open: own(() => push('Wall')) },
  {
    key: 'words',
    label: '词云',
    icon: 'cloud',
    open: own(() => push('Words', { source: 'mine' }))
  },
  { key: 'yearbook', label: '年鉴', icon: 'award', open: () => push('Yearbook') },
  { key: 'wiki', label: '维基', icon: 'wiki', open: () => push('Wiki') },
  { key: 'tinygrail', label: '小圣杯', icon: 'coin', open: () => push('Tinygrail') },
  { key: 'backup', label: '本地备份', icon: 'save', open: () => push('Backup') },
  { key: 'settings', label: '设置', icon: 'settings', open: () => push('Settings') },
  { key: 'more', label: '全部', icon: 'menu', open: () => push('More') }
]
