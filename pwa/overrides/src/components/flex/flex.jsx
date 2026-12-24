/**
 * 覆盖 Flex: Yoga 中含弹性子项的行会占满可用宽度, CSS 中位于非 stretch 的纵向容器内时则按内容收缩;
 * 中间隔着一层容器时, 由 data-shrink / data-fill 标记配合 index.html 中的样式处理;
 * 换行容器标记 data-wrap, 子项最宽不超过容器;
 * 底部对齐的横向容器标记 data-end, 子项内的百分比高度按容器高度计算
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

const DATA_SHRINK = { shrink: '' }
const DATA_FILL = { fill: '' }
const DATA_WRAP = { wrap: '' }
const DATA_END = { end: '' }

const hasFlexItem = children => Children.toArray(children).some(child => child?.type === FlexItem)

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
    <View
      style={fillStyle ? stl(flexStyle, fillStyle, style) : stl(flexStyle, style)}
      dataSet={
        childrenShrink
          ? DATA_SHRINK
          : wrap === 'wrap'
          ? DATA_WRAP
          : fillStyle
          ? DATA_FILL
          : direction === 'row' && align === 'end'
          ? DATA_END
          : undefined
      }
      {...restProps}
    >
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
