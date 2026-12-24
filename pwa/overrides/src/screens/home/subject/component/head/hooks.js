/**
 * 条目头部按刘海屏的状态栏高度排版, 网页在主屏幕模式下状态栏由系统占用, 高度为 0
 */
import { useHeadData as useUpstreamHeadData } from '@upstream/screens/home/subject/component/head/hooks'

export * from '@upstream/screens/home/subject/component/head/hooks'

/** 头部排版所需的最小状态栏高度 */
export const MIN_STATUS_BAR_HEIGHT = 44

export function useHeadData($) {
  const data = useUpstreamHeadData($)
  return { ...data, statusBarHeight: Math.max(data.statusBarHeight, MIN_STATUS_BAR_HEIGHT) }
}
