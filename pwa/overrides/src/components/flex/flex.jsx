/**
 * 覆盖 Flex: Yoga 中含弹性子项的行会占满可用宽度, CSS 中位于非 stretch 的纵向容器内时则按内容收缩
 */
import React, { Children, createContext, useContext, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { stl } from '@utils'
import FlexItem from '@upstream/components/flex/flex-item'
import { flexStyle as getFlexStyle } from '@upstream/components/flex/utils'

/** 直接父级 Flex 是否为子项按内容收缩的纵向容器 */
const ShrinkContext = createContext(false)

const STRETCH = { alignSelf: 'stretch' }
const FULL_WIDTH = { width: '100%' }

const hasFlexItem = children =>
  Children.toArray(children).some(child => child?.type === FlexItem)

function getFillStyle(style) {
  const { width, maxWidth, alignSelf, position } = StyleSheet.flatten(style) || {}
  if (width !== undefined || alignSelf !== undefined || position === 'absolute') return undefined
  return maxWidth === undefined ? STRETCH : FULL_WIDTH
}

function Flex({
  style,
  direction = 'row',
  wrap = 'nowrap',
  justify = 'start',
  align = 'center',
  children,
  ...restProps
}) {
  const flexStyle = useMemo(
    () => getFlexStyle({ direction, wrap, justify, align }),
    [direction, wrap, justify, align]
  )
  const shrink = useContext(ShrinkContext)
  const fillStyle =
    shrink && direction === 'row' && hasFlexItem(children) ? getFillStyle(style) : undefined
  const childrenShrink = direction === 'column' && align !== 'stretch'

  return (
    <View style={fillStyle ? stl(flexStyle, fillStyle, style) : stl(flexStyle, style)} {...restProps}>
      {childrenShrink === shrink ? (
        children
      ) : (
        <ShrinkContext.Provider value={childrenShrink}>{children}</ShrinkContext.Provider>
      )}
    </View>
  )
}

const MemoFlex = React.memo(Flex)

MemoFlex.Item = FlexItem

export default MemoFlex
