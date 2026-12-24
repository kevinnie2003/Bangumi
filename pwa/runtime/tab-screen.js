/**
 * 底部标签页容器: 未选中的页面保留布局, 只隐藏绘制, 与原生一致地保留滚动位置;
 * 原实现使用 display: none, 切换时滚动位置归零且所有元素重新测量
 */
import { StyleSheet, View } from 'react-native-web'
import { Deferred } from './components/deferred'

export function MaybeScreenContainer({ enabled, hasTwoStates, ...rest }) {
  return <View {...rest} />
}

export function MaybeScreen({ visible, enabled, freezeOnBlur, style, children, ...rest }) {
  return (
    <View {...rest} style={[style, styles.screen, !visible && styles.hidden]}>
      <Deferred>{children}</Deferred>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { contain: 'strict' },
  hidden: { visibility: 'hidden', pointerEvents: 'none' }
})
