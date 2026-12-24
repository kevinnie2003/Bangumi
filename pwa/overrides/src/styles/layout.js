/**
 * 底部标签栏高度按屏幕底部横条计算: 从主屏幕打开时页面延伸到屏幕底边, 按钮排在横条上方
 */
import { bottom as upstreamBottom, tabBarHeight as upstreamHeight } from '@upstream/styles/layout'
import { getHomeIndicatorHeight } from '../../../runtime/safe-area'

export * from '@upstream/styles/layout'

/** 标签栏按钮高度 */
const ITEM_HEIGHT = 50

export const tabBarHeight = Math.max(upstreamHeight, ITEM_HEIGHT + getHomeIndicatorHeight())

export const bottom = upstreamBottom - upstreamHeight + tabBarHeight
