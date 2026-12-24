/**
 * 父级高度不确定时 Yoga 取 height 作为 flex 基准, CSS 需要显式指定 auto
 */
import { StyleSheet } from 'react-native'
import { styles as upstream } from '@upstream/components/tab-view/tab-bar/item/styles'

const { flex, ...item } = upstream.item

export const styles = {
  ...upstream,
  ...StyleSheet.create({ item: { ...item, flexGrow: flex, flexShrink: 1, flexBasis: 'auto' } })
}
