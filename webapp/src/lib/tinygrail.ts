/** 小圣杯公开行情, 不含需要授权的交易 */
import { ensureOk, proxied } from './http'

const API = 'https://tinygrail.com/api'

async function fetchValue<T>(path: string) {
  const url = `${API}/${path}`
  const { State, Value, Message } = (await (await ensureOk(await proxied(url), url)).json()) as {
    State: number
    Value: T
    Message?: string
  }
  if (State !== 0) throw new Error(Message || '小圣杯暂时无法访问')
  return Value
}

export interface Chara {
  Id: number
  CharacterId: number
  Name: string
  Icon: string
  Current: number
  Fluctuation: number
  Total: number
  MarketValue: number
  Rate: number
  Rank: number
  Level: number
  Stars: number
  Bids: number
  Asks: number
  Change: number
  Sacrifices: number
  ListedDate?: string
  LastDeal?: string
  /** ICO 的参与人数与结束时间 */
  Users?: number
  End?: string
}

export type CharaList = 'mvc' | 'mrc' | 'mfc' | 'msrc' | 'mvi'

export const fetchCharas = async (list: CharaList, offset: number, size = 50) => {
  const items = await fetchValue<Chara[]>(`chara/${list}/${Math.floor(offset / size) + 1}/${size}`)
  const data = items.map(item => ({ ...item, id: item.CharacterId || item.Id }))
  return { data, total: items.length < size ? offset + items.length : undefined }
}

/** 没有上市时为 null */
export const fetchChara = async (id: number) => {
  const value = await fetchValue<Chara>(`chara/${id}`)
  return value.Current === undefined ? null : value
}

export interface Order {
  Price: number
  Amount: number
}

/** 不含价格为 0 的隐藏挂单 */
export async function fetchDepth(id: number) {
  const { Asks, Bids } = await fetchValue<{ Asks: Order[]; Bids: Order[] }>(`chara/depth/${id}`)
  const visible = (orders: Order[]) => orders.filter(({ Price }) => Price > 0)
  return { Asks: visible(Asks), Bids: visible(Bids) }
}

const MONTH = 30 * 24 * 60 * 60 * 1000

/** 最近三个月每天的收盘价 */
export async function fetchPrices(id: number) {
  const since = new Date(Date.now() - 3 * MONTH).toISOString().slice(0, 10)
  const items = await fetchValue<{ Time: string; End: number }[]>(`chara/charts/${id}/${since}`)
  // 收盘价为 0 的记录没有成交
  const days = new Map(
    items.filter(({ End }) => End > 0).map(({ Time, End }) => [Time.slice(0, 10), End])
  )
  return [...days].map(([date, price]) => ({ date, price }))
}

/** 角色图标: 小圣杯上传的图片只能取缩略图 */
export function iconOf(icon: string) {
  const url = icon.replace(/^(https?:)?\/\//, 'https://')
  const [, path] = url.match(/^https:\/\/tinygrail\.[^/]+(\/[^!?]+)/) || []
  return path ? `https://tinygrail.mange.cn${path}!w120` : url
}

const UNITS: [number, string][] = [
  [1e8, '亿'],
  [1e4, '万']
]

export function money(value: number) {
  const [unit, label] = UNITS.find(([size]) => Math.abs(value) >= size) || [1, '']
  return `${(value / unit).toFixed(unit === 1 ? 0 : 1)}${label}`
}
