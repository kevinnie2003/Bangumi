/**
 * 生成日历文件, 浏览器端与 Worker 共用
 */
const DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/

const escapeText = text =>
  String(text || '')
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\r\n|\r|\n/g, '\\n')

/** 2026-01-02T03:04:05.000Z → 20260102T030405Z */
const formatDate = date => date.replace(/\.\d{3}|[-:]/g, '')

/**
 * @param {[title: string, start: string, end: string, notes?: string][]} events 时间为 UTC
 * @returns {string | null} 参数不合法时返回 null
 */
export function createICS(events) {
  if (!Array.isArray(events) || !events.length) return null
  if (!events.every(item => Array.isArray(item) && DATE.test(item[1]) && DATE.test(item[2]))) {
    return null
  }

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bangumi//PWA//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events.flatMap(([title, start, end, notes]) => [
      'BEGIN:VEVENT',
      `UID:${formatDate(start)}-${encodeURIComponent(String(title || ''))}`,
      `DTSTAMP:${formatDate(start)}`,
      `DTSTART:${formatDate(start)}`,
      `DTEND:${formatDate(end)}`,
      `SUMMARY:${escapeText(title)}`,
      `DESCRIPTION:${escapeText(notes)}`,
      'END:VEVENT'
    ]),
    'END:VCALENDAR',
    ''
  ].join('\r\n')
}
