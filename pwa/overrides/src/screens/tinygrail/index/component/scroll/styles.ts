/**
 * 覆盖 src/screens/tinygrail/index/component/scroll/styles
 *
 * 网页中绝对定位的子项会计入滚动范围, 内容下方的背景改用阴影绘制
 */
import { memoStyles as upstreamStyles } from '@upstream/screens/tinygrail/index/component/scroll/styles'
import { _ } from '@stores'

export { heroGradient } from '@upstream/screens/tinygrail/index/component/scroll/styles'

export const memoStyles = () => {
  const styles = upstreamStyles()
  const { backgroundColor } = styles.container
  const offset = _.window.height / 2
  return {
    ...styles,
    pageBackground: {
      ...styles.pageBackground,
      bottom: 0,
      boxShadow: `0 ${offset}px 0 ${offset}px ${backgroundColor}`
    }
  }
}
