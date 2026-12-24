/** 把放送时间加入系统日历 */
import type { MarkedEpisode } from './api'
import { today } from './format'
import { airTime } from './onair'
import { CALENDAR_PATH } from './protocol'

const LIMIT = 13

/** 未放送章节的日历文件地址, 没有可添加的章节时为空 */
export function calendarUrl(title: string, marks: MarkedEpisode[], airAt?: number) {
  const [hour, minute] = (airTime(airAt) || '20:00').split(':').map(Number)
  const events = marks
    .filter(({ episode }) => episode.type === 0 && episode.airdate >= today())
    .slice(0, LIMIT)
    .flatMap(({ episode }) => {
      const [year, month, day] = episode.airdate.split('-').map(Number)
      const start = new Date(year, month - 1, day, hour, minute)
      if (Number.isNaN(start.getTime())) return []
      const end = new Date(start.getTime() + 24 * 60 * 1000)
      const name = `${title} 第${episode.sort}话`
      return [[name, start.toISOString(), end.toISOString(), episode.nameCN || episode.name]]
    })
  return events.length ? `${CALENDAR_PATH}?e=${encodeURIComponent(JSON.stringify(events))}` : ''
}
