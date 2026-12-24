/**
 * 覆盖 src/constants/api/tinygrail
 *
 * 上游的 K 线只请求当天的成交, 当天无成交时整页空白, 这里改为请求全部历史
 */
import { API_TINYGRAIL_CHARTS as upstreamCharts } from '@upstream/constants/api/tinygrail'

import type { Id } from '@types'

export * from '@upstream/constants/api/tinygrail'

/** 小圣杯上线日期 */
const CHARTS_START = '2019-08-08'

/** 交易记录 */
export const API_TINYGRAIL_CHARTS = (monoId: Id = 0, date = CHARTS_START) =>
  upstreamCharts(monoId, date)
