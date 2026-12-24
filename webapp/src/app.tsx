import type { FunctionComponent } from 'preact'
import { useRef } from 'preact/hooks'
import { selectTab, stack, tab, TAB_KEYS, type RouteName, type TabKey } from './lib/router'
import { Discovery } from './screens/discovery'
import { Episodes } from './screens/episodes'
import { Friends } from './screens/friends'
import { Group } from './screens/group'
import { Home } from './screens/home'
import { Index, Indexes } from './screens/indexes'
import { Login } from './screens/login'
import { Mono } from './screens/mono'
import { Notices } from './screens/notices'
import { Profile } from './screens/profile'
import { Rakuen } from './screens/rakuen'
import { Calendar } from './screens/calendar'
import { Rank } from './screens/rank'
import { Say } from './screens/say'
import { Search } from './screens/search'
import { Settings } from './screens/settings'
import { Subject } from './screens/subject'
import { Characters, Comments, Reviews, Staff, SubjectInfo, Topics } from './screens/subject-lists'
import { Timeline, UserTimeline } from './screens/timeline'
import { Topic } from './screens/topic'
import { Icon, type IconName } from './ui/icon'
import { Overlays, Toast } from './ui/overlay'
import { ActiveContext, TabContext } from './ui/scroll'
import { Stack } from './ui/stack'

const SCREENS: Record<RouteName, FunctionComponent<any>> = {
  Calendar,
  Characters,
  Comments,
  Episodes,
  Friends,
  Group,
  Index,
  Indexes,
  Login,
  Mono,
  Notices,
  Rank,
  Reviews,
  Say,
  Search,
  Settings,
  Staff,
  Subject,
  SubjectInfo,
  Topic,
  Topics,
  User: Profile,
  UserTimeline
}

const TABS: Record<TabKey, { label: string; icon: IconName; Screen: FunctionComponent<any> }> = {
  discovery: { label: '发现', icon: 'home', Screen: Discovery },
  timeline: { label: '时间胶囊', icon: 'clock', Screen: Timeline },
  home: { label: '进度', icon: 'star-outline', Screen: Home },
  rakuen: { label: '超展开', icon: 'message', Screen: Rakuen },
  user: { label: '时光机', icon: 'account', Screen: Profile }
}

/** 底部标签页, 首次选中时渲染, 之后保持挂载 */
function Root() {
  const active = tab.value
  const visited = useRef(new Set<TabKey>())
  visited.current.add(active)
  const isCovered = stack.value.length > 0

  return (
    <div class='root screen'>
      {TAB_KEYS.filter(key => visited.current.has(key)).map(key => {
        const { Screen } = TABS[key]
        return (
          <div key={key} class='tabs' data-hidden={key !== active}>
            <TabContext.Provider value={key}>
              <ActiveContext.Provider value={key === active && !isCovered}>
                <Screen />
              </ActiveContext.Provider>
            </TabContext.Provider>
          </div>
        )
      })}
      <nav class='tab-items'>
        {TAB_KEYS.map(key => (
          <button
            key={key}
            class='tab-item'
            data-active={key === active}
            onClick={() => selectTab(key)}
          >
            <Icon name={TABS[key].icon} size={24} />
            {TABS[key].label}
          </button>
        ))}
      </nav>
    </div>
  )
}

export const App = () => (
  <>
    <Stack screens={SCREENS}>
      <Root />
    </Stack>
    <Overlays />
    <Toast />
  </>
)
