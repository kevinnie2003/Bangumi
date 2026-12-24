/**
 * 切换楼层筛选会更换列表组件, 更换后保持原来的滚动位置
 */
import { useEffect, useRef } from 'react'
import { observer } from 'mobx-react'
import { useStore } from '@stores'
import UpstreamList from '@upstream/screens/rakuen/topic/component/list'

function ListWrap(props) {
  const { forwardRef } = props
  const { $ } = useStore()
  const { filterType } = $.state
  const filterTypeRef = useRef(filterType)

  useEffect(() => {
    if (filterTypeRef.current === filterType) return
    filterTypeRef.current = filterType

    // 新列表完成首次测量后再滚动
    const offset = $.onScrollY
    const frame = requestAnimationFrame(() => {
      forwardRef?.current?.scrollToOffset({ offset, animated: false })
    })
    return () => cancelAnimationFrame(frame)
  }, [$, filterType, forwardRef])

  return <UpstreamList {...props} />
}

export default observer(ListWrap)
