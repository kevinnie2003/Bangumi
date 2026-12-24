/**
 * 覆盖 src/screens/tinygrail/trade/k-line/utils
 *
 * 图表只展示最后 100 根, 上游会先补全整段历史的空档再截取, 这里先截取再计算
 */
import { getKData as upstreamGetKData } from '@upstream/screens/tinygrail/trade/k-line/utils'

export * from '@upstream/screens/tinygrail/trade/k-line/utils'

type Item = {
  time: string
  begin: number
  end: number
  low: number
  high: number
  amount: number
  price: number
}

/** 比展示数量多一根, 上游会在开头补一根价格从 0 开始的 */
const LIMIT = 101

/** 接口时间不带时区, 统一按 UTC 换算, 只用于求差值 */
const parse = (time: string) => Date.parse(`${time.slice(0, 19)}Z`)

/** 截取最后 LIMIT 个间隔内的成交, 更早的一笔收盘价作为开头, 间隔从首笔成交当天的 0 点起算 */
export function sliceRecent(data: Item[], distance: number) {
  if (!data.length) return data

  const start = parse(`${data[0].time.slice(0, 11)}00:00:00`)
  const lastIndex = Math.floor((parse(data[data.length - 1].time) - start) / distance)
  const from = start + (lastIndex - LIMIT) * distance
  const index = data.findIndex(item => parse(item.time) >= from)
  if (index <= 0) return data

  const { end } = data[index - 1]
  return [
    {
      time: new Date(from).toISOString().slice(0, 19),
      begin: end,
      end,
      low: end,
      high: end,
      amount: 0,
      price: 0
    },
    ...data.slice(index)
  ]
}

/** 获取 K 线数据 */
export function getKData(data: Item[] = [], distance: number) {
  return upstreamGetKData(sliceRecent(data, distance), distance)
}
