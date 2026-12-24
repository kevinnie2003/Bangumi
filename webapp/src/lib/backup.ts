/** 导出收藏与 App 数据 */
import { formatDate, statusLabel, typeLabel } from './format'
import { DEFAULTS, type Settings } from './settings'
import { readLocal, writeLocal } from './store'
import type { Collected } from './types'

/** 可备份的本地数据, 不含登录信息 */
const KEYS = [
  'settings',
  'blocks',
  'remarks',
  'bookmarks',
  'visits',
  'pins',
  'air-times',
  'jumps',
  'browse',
  'search-history'
]

const APP = 'bangumi-web'

export function createBackup() {
  const data = Object.fromEntries(KEYS.map(key => [key, readLocal<unknown>(key)]))
  if (data.settings) {
    data.settings = { ...(data.settings as Settings), baiduKey: DEFAULTS.baiduKey }
  }
  return JSON.stringify({ app: APP, version: 1, time: Date.now(), data }, null, 2)
}

export function restoreBackup(text: string) {
  let backup: { app?: string; data?: Record<string, unknown> }
  try {
    backup = JSON.parse(text)
  } catch {
    throw new Error('文件不是有效的备份')
  }
  if (backup?.app !== APP || !backup.data) throw new Error('文件不是有效的备份')
  KEYS.forEach(key => {
    const value = backup.data![key]
    if (!value || typeof value !== 'object') return
    const isArray = Array.isArray(value)
    if (isArray !== (key === 'bookmarks' || key === 'pins')) return
    if (key === 'settings') {
      const { baiduKey } = readLocal<Settings>('settings') || DEFAULTS
      writeLocal(key, { ...value, baiduKey })
      return
    }
    writeLocal(key, value)
  })
}

const HEADERS = [
  '条目 ID',
  '类型',
  '中文名',
  '原名',
  '状态',
  '评分',
  '标签',
  '吐槽',
  '话数进度',
  '卷数进度',
  '仅自己可见',
  '更新时间',
  '网址'
]

/** 以公式字符开头的内容前加单引号, 避免在表格软件中被执行 */
const cell = (value: string | number) => {
  const text = String(value)
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** 开头的 BOM 使 Excel 按 UTF-8 打开 */
export const toCsv = (items: Collected[]) =>
  '\ufeff' +
  [
    HEADERS,
    ...items.map(({ subject, type, rate, tags, comment, epStatus, volStatus, ...item }) => [
      subject.id,
      typeLabel(subject.type),
      subject.nameCN,
      subject.name,
      statusLabel(type, subject.type),
      rate || '',
      tags.join(' '),
      comment,
      Math.max(0, epStatus),
      Math.max(0, volStatus),
      item.private ? '是' : '',
      formatDate(item.updatedAt, true),
      `https://bgm.tv/subject/${subject.id}`
    ])
  ]
    .map(row => row.map(cell).join(','))
    .join('\r\n')
