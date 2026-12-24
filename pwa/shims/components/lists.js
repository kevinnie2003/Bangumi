/**
 * FlatList / SectionList: 沿用 react-native-web 的虚拟列表, 滚动容器换成 ScrollView 替身
 */
import { FlatList as RNWFlatList, SectionList as RNWSectionList } from 'react-native-web'
import ScrollView from './scroll-view'

const renderScrollComponent = props => <ScrollView {...props} />

export const FlatList = props => (
  <RNWFlatList renderScrollComponent={renderScrollComponent} {...props} />
)

export const SectionList = props => (
  <RNWSectionList renderScrollComponent={renderScrollComponent} {...props} />
)
