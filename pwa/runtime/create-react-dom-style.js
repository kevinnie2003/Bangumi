/**
 * 包装 react-native-web 的样式转换: Yoga 的 flex: 0 等同 0 0 auto, CSS 则是 0 1 0%
 */
import createReactDOMStyle from 'react-native-web/dist/exports/StyleSheet/compiler/createReactDOMStyle'

export default function createYogaDOMStyle(style, isInline) {
  const result = createReactDOMStyle(style, isInline)
  if (result.flex === 0) result.flex = '0 0 auto'
  return result
}
