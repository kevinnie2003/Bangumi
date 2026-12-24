/** 放送时间与站点, 来自公开数据集 bangumi-data */
import { useQuery } from './query'
import { persisted } from './store'

const SOURCES = [
  'https://cdn.jsdelivr.net/npm/bangumi-data@0.3/dist/data.json',
  'https://unpkg.com/bangumi-data@0.3/dist/data.json'
]

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

interface Item {
  begin: string
  end: string
  broadcast?: string
  sites: { site: string; id?: string; url?: string }[]
}

interface Source {
  siteMeta: Record<
    string,
    { title: string; urlTemplate: string; type: 'info' | 'onair' | 'resource'; regions?: string[] }
  >
  items: Item[]
}

/** 条目 ID 对应的首播时间, 毫秒 */
export type OnAir = Record<string, number>

interface Dataset {
  onAir: OnAir
  /** 条目 ID 对应的站点与站内 ID */
  sites: Record<string, [site: string, id: string][]>
  meta: Record<string, { title: string; url: string; isStream: boolean }>
}

async function fetchDataset(): Promise<Dataset> {
  for (const source of SOURCES) {
    try {
      const { items, siteMeta } = (await (await fetch(source)).json()) as Source
      const since = Date.now() - 400 * DAY
      const result: Dataset = { onAir: {}, sites: {}, meta: {} }
      Object.entries(siteMeta).forEach(([site, { title, urlTemplate, type }]) => {
        if (type !== 'resource' && site !== 'bangumi')
          result.meta[site] = { title, url: urlTemplate, isStream: type === 'onair' }
      })
      items.forEach(({ begin, end, broadcast, sites }) => {
        const id = sites.find(item => item.site === 'bangumi')?.id
        if (!id) return
        const links = sites.flatMap<[string, string]>(item =>
          result.meta[item.site] && (item.id || item.url) ? [[item.site, item.url || item.id!]] : []
        )
        if (links.length) result.sites[id] = links
        const time = Date.parse(broadcast?.split('/')[1] || begin)
        const isOld = end ? Date.parse(end) < Date.now() - WEEK : time < since
        if (time && !isOld) result.onAir[id] = time
      })
      return result
    } catch {}
  }
  throw new Error('放送数据加载失败')
}

const useDataset = () => useQuery('dataset', fetchDataset, { ttl: WEEK }).data

/** 自定义的放送时间, 条目 ID 对应 [星期, 时, 分] */
export const customAirTimes = persisted<Record<string, [number, number, number]>>('air-times', {})

function nextTime([weekday, hour, minute]: [number, number, number]) {
  const date = new Date()
  date.setHours(hour, minute, 0, 0)
  date.setDate(date.getDate() + ((weekday - weekdayOf(date) + 7) % 7))
  return date.getTime()
}

export function useOnAir(): OnAir | undefined {
  const data = useDataset()?.onAir
  const custom = Object.entries(customAirTimes.value)
  if (!custom.length) return data
  return { ...data, ...Object.fromEntries(custom.map(([id, value]) => [id, nextTime(value)])) }
}

export interface SiteLink {
  site: string
  id: string
  title: string
  url: string
  isStream: boolean
}

export function useSites(id: number): SiteLink[] {
  const data = useDataset()
  return (data?.sites[id] || []).flatMap(([site, value]) => {
    const meta = data!.meta[site]
    if (!meta) return []
    const url = value.startsWith('http') ? value : meta.url.replace('{{id}}', value)
    return [{ site, id: value, title: meta.title, url, isStream: meta.isStream }]
  })
}

const pad = (value: number) => String(value).padStart(2, '0')

export function airTime(time?: number) {
  if (!time) return ''
  const date = new Date(time)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 星期一为 1, 星期日为 7 */
export const weekdayOf = (time: number | Date) => new Date(time).getDay() || 7

export const WEEKDAYS = ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日']
