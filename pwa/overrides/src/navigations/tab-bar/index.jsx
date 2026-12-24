/**
 * 外层容器比标签栏高出一个安全区, 高出的透明部分不拦截手势 (样式见 public/index.html)
 */
import UpstreamTabBar from '@upstream/navigations/tab-bar'

export * from '@upstream/navigations/tab-bar'

export default function TabBar(props) {
  return (
    <div data-tab-bar='' style={{ display: 'contents' }}>
      <UpstreamTabBar {...props} />
    </div>
  )
}
