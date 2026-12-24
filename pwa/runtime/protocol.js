/**
 * 浏览器端与 Worker 之间的转发约定, 两侧共用
 */

/** 接口与网页转发: /_proxy/https/bgm.tv/path?query */
export const PROXY_PREFIX = '/_proxy/'

/** 图片转发 (需要 Referer 才能访问的图床): /_image/https/host/path?query */
export const IMAGE_PREFIX = '/_image/'

/** 内嵌网页转发, 响应强制沙箱: /_frame/https/host/path?query */
export const FRAME_PREFIX = '/_frame/'

/** 访问口令页面 */
export const AUTH_PATH = '/_auth'

/** 日历文件: /_ics?e=[[标题, 开始, 结束, 备注], ...] */
export const CALENDAR_PATH = '/_ics'

/** 请求来自本应用的标记, 普通页面跳转与跨站请求都带不上 */
export const APP_HEADER = 'x-bgm-pwa'

/** 浏览器禁止脚本设置的请求头, 改名后携带 */
export const FORWARD_PREFIX = 'x-fwd-'

/** 需要改名携带的请求头 */
export const RENAMED_HEADERS = [
  'cookie',
  'user-agent',
  'referer',
  'origin',
  'sec-fetch-site',
  'sec-fetch-mode',
  'sec-fetch-dest',
  'sec-fetch-user'
]

/** 上游 Set-Cookie (JSON 数组, 已做 URI 编码), 浏览器读不到原头 */
export const SET_COOKIE_HEADER = 'x-fwd-set-cookie'

/** 上游跳转后的最终地址 */
export const FINAL_URL_HEADER = 'x-fwd-final-url'

/** 未通过访问口令 */
export const AUTH_REQUIRED_HEADER = 'x-bgm-pwa-auth'

/** 图片转发时指定 Referer 的查询参数 */
export const IMAGE_REFERER_PARAM = '__referer'
