/**
 * 从头图开始上下滑动时也能滚动列表
 */
import UpstreamParallaxImage from '@upstream/screens/user/zone/component/parallax-image'
import { DragThrough } from '../../../../../../../runtime/components/drag-through'

export default function ParallaxImage() {
  return (
    <DragThrough>
      <UpstreamParallaxImage />
    </DragThrough>
  )
}
