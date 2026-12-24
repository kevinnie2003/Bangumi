/**
 * 抵消 hooks 中补足的状态栏高度, 使封面仍紧随导航栏
 */
import { View } from 'react-native'
import { observer } from 'mobx-react'
import { _ } from '@stores'
import { useInsets } from '@utils/hooks'
import UpstreamHead from '@upstream/screens/home/subject/component/head'
import { MIN_STATUS_BAR_HEIGHT } from './hooks'

function Head(props) {
  const { statusBarHeight } = useInsets()
  const offset = Math.max(MIN_STATUS_BAR_HEIGHT - statusBarHeight, 0)
  return (
    <View style={{ marginTop: -_.r(offset) }}>
      <UpstreamHead {...props} />
    </View>
  )
}

export default observer(Head)
