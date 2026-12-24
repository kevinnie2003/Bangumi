/** Bangumi 表情 */
const BASE = 'https://bgm.tv/img/smiles'

const TV500_GIF = new Set([500, 501, 505, 515, 516, 517, 518, 519, 521, 522, 523])

const pad = (value: number) => String(value).padStart(2, '0')

export function emojiUrl(code: string) {
  const [, name, digits] = code.match(/^(bgm|musume_|blake_)(\d+)$/) || []
  if (!name) return ''
  if (name !== 'bgm') return `${BASE}/${name.slice(0, -1)}/${name}${digits}.gif`
  const id = Number(digits)
  if (id >= 500) return `${BASE}/tv_500/bgm_${id}.${TV500_GIF.has(id) ? 'gif' : 'png'}`
  if (id >= 200) return `${BASE}/tv_vs/bgm_${id}.png`
  if (id >= 24) return `${BASE}/tv/${pad(id - 23)}.gif`
  return `${BASE}/bgm/${pad(id)}.${id === 11 || id === 23 ? 'gif' : 'png'}`
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => `bgm${pad(from + index)}`)

export const EMOJI_GROUPS = [
  { label: 'TV', codes: range(24, 125) },
  { label: 'VS', codes: range(200, 238) },
  { label: '500', codes: range(500, 529) },
  { label: '经典', codes: range(1, 23) }
]

/** 贴贴的可选项, 值为接口使用的编号 */
export const REACTION_VALUES = [0, 79, 54, 140, 62, 122, 104, 80, 141, 88, 85, 90]

/** 时间胶囊支持的贴贴 */
export const SAY_REACTION_VALUES = [0, 104, 54, 140, 122, 90, 88, 80]

export const reactionUrl = (value: number) => `${BASE}/tv/${pad(value ? value - 39 : 44)}.gif`
