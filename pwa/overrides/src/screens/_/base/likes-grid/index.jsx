/**
 * 贴贴面板打开时, 点按任意位置后关闭
 */
import { useEffect } from 'react'
import { uiStore } from '@stores'
import { LikesGrid as UpstreamLikesGrid } from '@upstream/screens/_/base/likes-grid'

export function LikesGrid(props) {
  const { visible, floorId } = props

  useEffect(() => {
    if (!visible) return

    // 表情与贴贴按钮自身的点按先处理
    const handleClick = () => {
      setTimeout(() => {
        const { likesGrid } = uiStore
        if (likesGrid.visible && likesGrid.floorId === floorId) uiStore.closeLikesGrid()
      }, 0)
    }
    window.addEventListener('click', handleClick, true)
    return () => window.removeEventListener('click', handleClick, true)
  }, [visible, floorId])

  return <UpstreamLikesGrid {...props} />
}

export default LikesGrid
