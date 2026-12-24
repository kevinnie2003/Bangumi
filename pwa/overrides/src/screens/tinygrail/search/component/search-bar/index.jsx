/**
 * 外层横向容器中, Yoga 会把搜索栏限制在父级宽度内, CSS 需要显式占满
 */
import { View } from 'react-native'
import UpstreamSearchBar from '@upstream/screens/tinygrail/search/component/search-bar'

export default function SearchBar() {
  return (
    <View style={{ flex: 1 }}>
      <UpstreamSearchBar />
    </View>
  )
}
