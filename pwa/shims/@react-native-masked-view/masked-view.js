/**
 * MaskedView 替身: 上游仅用它做纵向羽化 (线性渐变遮罩), 换算为 CSS mask-image
 */
import { StyleSheet, View } from 'react-native-web'
import { Children } from 'react'

function getMask(element) {
  const { colors, locations } = Children.only(element).props
  if (!colors) return undefined
  const stops = colors.map((color, index) =>
    locations?.[index] === undefined ? color : `${color} ${locations[index] * 100}%`
  )
  return `linear-gradient(to bottom, ${stops.join(', ')})`
}

export default function MaskedView({ style, maskElement, children }) {
  const mask = getMask(maskElement)
  return (
    <View style={[StyleSheet.flatten(style), mask && { maskImage: mask, WebkitMaskImage: mask }]}>
      {children}
    </View>
  )
}
