/**
 * 覆盖 src/screens/home/subject/store/fetch/oss
 *
 * 剧照与视频的云端缓存超过 7 天时, 上游弃用缓存并重新抓取; 这里先展示旧缓存, 抓取成功后替换
 */
import { get } from '@utils/kv'
import Upstream from '@upstream/screens/home/subject/store/fetch/oss'

import type { ResultData } from '@utils/kv/type'
import type { VideoItem } from '@upstream/screens/home/subject/types'

type ThirdParty = ResultData<{
  videos?: VideoItem[]
  epsThumbs?: string[]
  epsThumbsHeader?: { Referer?: string }
}>

export default class Oss extends Upstream {
  /** 装载第三方数据, 返回是否需要重新抓取 */
  getThirdParty = (upstream => async () => {
    const needUpdate = await upstream()
    if (!needUpdate || this.state.epsThumbs.length || this.state.videos.length) return needUpdate

    try {
      const data = await get<ThirdParty>(`douban_${this.subjectId}`)
      const { videos = [], epsThumbs = [], epsThumbsHeader = {} } = data || {}
      if (videos.length || epsThumbs.length) {
        this.setState({ videos, epsThumbs, epsThumbsHeader })
      }
    } catch {}

    return needUpdate
  })(this.getThirdParty)
}
