/**
 * expo-calendar 替身: 网页不能写入系统日历, 把日程生成日历文件, 由用户点按后交给系统添加
 */
import { createICS } from '../runtime/ics'
import { CALENDAR_PATH } from '../runtime/protocol'
import { shareFile } from '../runtime/share-file'

const CALENDAR_ID = 'ics'

/** 批量添加时逐条写入, 间隔内的合并为一个文件 */
const BATCH_MS = 500

/** 地址过长时服务器会拒绝, 只提供保存文件 */
const MAX_URL_LENGTH = 12000

export const EntityTypes = { EVENT: 'event', REMINDER: 'reminder' }
export const CalendarAccessLevel = { OWNER: 'owner' }

export const requestCalendarPermissionsAsync = async () => ({ status: 'granted', granted: true })
export const getCalendarPermissionsAsync = requestCalendarPermissionsAsync
export const getDefaultCalendarAsync = async () => ({
  id: CALENDAR_ID,
  source: { id: CALENDAR_ID }
})
export const getCalendarsAsync = async () => []
export const createCalendarAsync = async () => CALENDAR_ID
export const getEventsAsync = async () => []

let batch = null

async function flush({ events, resolve }) {
  batch = null
  const file = new File([createICS(events)], 'bangumi.ics', { type: 'text/calendar' })
  const url = `${CALENDAR_PATH}?e=${encodeURIComponent(JSON.stringify(events))}`
  const added = await shareFile(file, {
    title: events.length > 1 ? `${events.length} 个日程` : events[0][0],
    link: url.length > MAX_URL_LENGTH ? null : { label: '添加到日历', url },
    tip: '若没有弹出日历, 请保存文件后在「文件」中打开'
  })
  resolve(added ? CALENDAR_ID : '')
}

/** 返回空字符串表示用户取消 */
export function createEventAsync(calendarId, { title, startDate, endDate, notes }) {
  if (!batch) {
    batch = { events: [] }
    batch.promise = new Promise(resolve => (batch.resolve = resolve))
  }
  batch.events.push([title, startDate, endDate, notes])
  clearTimeout(batch.timer)
  batch.timer = setTimeout(flush, BATCH_MS, batch)
  return batch.promise
}
