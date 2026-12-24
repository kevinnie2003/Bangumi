/**
 * Squircle: 用 CSS clip-path 裁切, 轨迹沿用上游的 getMaskPath
 */
import { observer } from 'mobx-react'
import { systemStore } from '@stores'
import { Component } from '@components/component'
import Radius from '@upstream/components/squircle/radius'
import { getMaskPath, getSquircleShape } from '@upstream/components/squircle/utils'

export const Squircle = observer(({ style, width = 0, height = 0, radius, children }) => {
  if (!radius || (!width && !height)) {
    return (
      <Component style={style} id='component-squircle'>
        {children}
      </Component>
    )
  }

  if (!systemStore.setting.squircle) {
    return (
      <Radius style={style} width={width} height={height} radius={radius}>
        {children}
      </Radius>
    )
  }

  const { radius: squircleRadius, roundness } = getSquircleShape({ width, height, radius })
  const clipPath = `path("${getMaskPath({
    width: width || height,
    height: height || width,
    radius: squircleRadius,
    roundness
  })}")`
  return (
    <Component style={[style, { clipPath, WebkitClipPath: clipPath }]} id='component-squircle'>
      {children}
    </Component>
  )
})

export default Squircle
