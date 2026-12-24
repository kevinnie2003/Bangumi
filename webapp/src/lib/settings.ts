/** 用户设置 */
import { computed, effect, signal } from '@preact/signals'
import { persisted } from './store'

export interface Settings {
  theme: 'system' | 'light' | 'dark'
  /** 进度页显示游戏 */
  hasGame: boolean
  /** 进度页的排列方式 */
  homeSort: 'updated' | 'airing'
  /** 时光机的展示方式 */
  isGrid: boolean
  /** 帖子内自动显示图片 */
  hasTopicImages: boolean
  /** 隐藏评分 */
  isScoreHidden: boolean
}

export const settings = persisted<Settings>('settings', {
  theme: 'system',
  hasGame: true,
  homeSort: 'updated',
  isGrid: false,
  hasTopicImages: true,
  isScoreHidden: false
})

export const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
  settings.value = { ...settings.value, [key]: value }
}

const query = window.matchMedia('(prefers-color-scheme: dark)')
const isSystemDark = signal(query.matches)
query.addEventListener('change', event => (isSystemDark.value = event.matches))

export const isDark = computed(() => {
  const { theme } = settings.value
  return theme === 'system' ? isSystemDark.value : theme === 'dark'
})

effect(() => {
  document.documentElement.dataset.theme = isDark.value ? 'dark' : 'light'
  const color = isDark.value ? '#000000' : '#ffffff'
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
    meta.setAttribute('content', color)
  })
})
