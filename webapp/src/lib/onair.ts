/** 放送时间, 来自公开数据集 bangumi-data */
import { useQuery } from './query'

const SOURCES = [
  'https://cdn.jsdelivr.net/npm/bangumi-data@0.3/dist/data.json',
  'https://unpkg.com/bangumi-data@0.3/dist/data.json'
]

const WEEK = 7 * 24 * 60 * 60 * 1000

interface Item {
  begin: string
  end: string
  broadcast?: string
  sites: { site: string; id: string }[]
}

/** 条目 ID 对应的首播时间, 毫秒 */
export type OnAir = Record<string, number>

async function fetchOnAir(): Promise<OnAir> {
  for (const source of SOURCES) {
    try {
      const { items } = (await (await fetch(source)).json()) as { items: Item[] }
      const since = Date.now() - 400 * 24 * 60 * 60 * 1000
      const result: OnAir = {}
      items.forEach(({ begin, end, broadcast, sites }) => {
        const time = Date.parse(broadcast?.split('/')[1] || begin)
        const isOld = end ? Date.parse(end) < Date.now() - WEEK : time < since
        if (!time || isOld) return
        const id = sites.find(item => item.site === 'bangumi')?.id
        if (id) result[id] = time
      })
      return result
    } catch {}
  }
  throw new Error('放送时间加载失败')
}

export const useOnAir = () => useQuery('onair', fetchOnAir, { ttl: WEEK }).data

const pad = (value: number) => String(value).padStart(2, '0')

export function airTime(time?: number) {
  if (!time) return ''
  const date = new Date(time)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 星期一为 1, 星期日为 7 */
export const weekdayOf = (time: number | Date) => new Date(time).getDay() || 7

export const WEEKDAYS = ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日']
