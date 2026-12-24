import type { FunctionComponent } from 'preact'
import { useRef } from 'preact/hooks'
import { selectTab, stack, tab, TAB_KEYS, type RouteName, type TabKey } from './lib/router'
import { settings } from './lib/settings'
import { Blocks } from './screens/blocks'
import { Bookmarks } from './screens/bookmarks'
import { Browse } from './screens/browse'
import { Blogs, More, News, Recommend, Series, Tags, Yearbook } from './screens/channels'
import { Backup, Wall, Words } from './screens/collection-views'
import { Discovery } from './screens/discovery'
import { Dollars } from './screens/dollars'
import { Episodes } from './screens/episodes'
import { Friends } from './screens/friends'
import { Group } from './screens/group'
import { Groups, Members } from './screens/groups'
import { Home } from './screens/home'
import { Index, Indexes } from './screens/indexes'
import { Jumps, MenuLayout, SubjectLayout } from './screens/layouts'
import { Login } from './screens/login'
import { Chat, Messages } from './screens/messages'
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
import { Collects, Pilgrimage } from './screens/subject-extras'
import { Characters, Comments, Reviews, Staff, SubjectInfo, Topics } from './screens/subject-lists'
import { Timeline, UserTimeline } from './screens/timeline'
import { Tinygrail, TinygrailChara } from './screens/tinygrail'
import { Topic } from './screens/topic'
import { UserList } from './screens/user-list'
import { Revisions, Wiki } from './screens/wiki'
import { Icon, type IconName } from './ui/icon'
import { Overlays, Toast } from './ui/overlay'
import { ActiveContext, TabContext } from './ui/scroll'
import { Stack } from './ui/stack'

const SCREENS: Record<RouteName, FunctionComponent<any>> = {
  Backup,
  Blocks,
  Blogs,
  Bookmarks,
  Browse,
  Calendar,
  Characters,
  Chat,
  Collects,
  Comments,
  Dollars,
  Episodes,
  Friends,
  Group,
  Groups,
  Index,
  Indexes,
  Jumps,
  Login,
  Members,
  MenuLayout,
  Messages,
  Mono,
  More,
  News,
  Notices,
  Pilgrimage,
  Rank,
  Recommend,
  Reviews,
  Revisions,
  Say,
  Search,
  Series,
  Settings,
  Staff,
  Subject,
  SubjectInfo,
  SubjectLayout,
  Tags,
  Tinygrail,
  TinygrailChara,
  Topic,
  Topics,
  User: Profile,
  UserList,
  UserTimeline,
  Wall,
  Wiki,
  Words,
  Yearbook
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
        {TAB_KEYS.filter(key => key === active || !settings.value.hiddenTabs.includes(key)).map(
          key => (
            <button
              key={key}
              class='tab-item'
              data-active={key === active}
              onClick={() => selectTab(key)}
            >
              <Icon name={TABS[key].icon} size={24} />
              {TABS[key].label}
            </button>
          )
        )}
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
