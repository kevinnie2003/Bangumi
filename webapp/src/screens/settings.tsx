/** 设置 */
import type { ComponentChildren } from 'preact'
import { clearQueries } from '../lib/query'
import { popToRoot, push } from '../lib/router'
import { logout, me, session } from '../lib/session'
import { setSetting, settings, type Settings as SettingValues } from '../lib/settings'
import { clearCache } from '../lib/store'
import { Header, Segments, Switch } from '../ui/common'
import { Icon } from '../ui/icon'
import { Avatar } from '../ui/image'
import { confirm, toast } from '../ui/overlay'
import { Scroll } from '../ui/scroll'

const Row = ({
  label,
  note,
  children
}: {
  label: string
  note?: string
  children?: ComponentChildren
}) => (
  <div class='row gap setting'>
    <div class='grow'>
      {label}
      {note && <p class='sub small'>{note}</p>}
    </div>
    {children}
  </div>
)

const Toggle = ({ name, label, note }: { name: KeysOf<boolean>; label: string; note?: string }) => (
  <Row label={label} note={note}>
    <Switch label={label} isOn={settings.value[name]} onChange={value => setSetting(name, value)} />
  </Row>
)

type KeysOf<T> = {
  [K in keyof SettingValues]: SettingValues[K] extends T ? K : never
}[keyof SettingValues]

export function Settings() {
  const user = me.value
  return (
    <div class='screen'>
      <Header title='设置' />
      <Scroll>
        <div class='setting-group'>
          {user ? (
            <Row
              label={user.nickname}
              note={session.value.isExpired ? '登录已过期' : `@${user.username}`}
            >
              <Avatar src={user.avatar.medium} size={36} />
            </Row>
          ) : null}
          {(!user || session.value.isExpired) && (
            <button class='row gap setting' onClick={() => push('Login')}>
              <span class='grow main'>登录</span>
              <Icon name='right' size={20} class='sub' />
            </button>
          )}
        </div>
        <h3 class='setting-title'>外观</h3>
        <div class='setting-group'>
          <div class='setting'>
            <Segments<SettingValues['theme']>
              options={[
                { value: 'system', label: '跟随系统' },
                { value: 'light', label: '浅色' },
                { value: 'dark', label: '深色' }
              ]}
              value={settings.value.theme}
              onChange={value => setSetting('theme', value)}
            />
          </div>
          <Toggle name='isScoreHidden' label='隐藏评分' note='不显示条目的评分与排名' />
        </div>
        <h3 class='setting-title'>进度</h3>
        <div class='setting-group'>
          <div class='setting'>
            <Segments<SettingValues['homeSort']>
              options={[
                { value: 'updated', label: '按最近标记排序' },
                { value: 'airing', label: '按放送时间排序' }
              ]}
              value={settings.value.homeSort}
              onChange={value => setSetting('homeSort', value)}
            />
          </div>
          <Toggle name='hasGame' label='显示游戏' />
        </div>
        <h3 class='setting-title'>帖子</h3>
        <div class='setting-group'>
          <Toggle name='hasTopicImages' label='自动显示图片' note='关闭后点按才加载正文中的图片' />
        </div>
        <h3 class='setting-title'>其他</h3>
        <div class='setting-group'>
          <button
            class='row gap setting'
            onClick={async () => {
              await clearCache()
              clearQueries()
              toast('已清除缓存')
            }}
          >
            <span class='grow'>清除缓存</span>
          </button>
          {user && (
            <button
              class='row gap setting danger'
              onClick={async () => {
                if (!(await confirm('退出登录?', '退出登录'))) return
                logout()
                await clearCache()
                clearQueries()
                popToRoot()
              }}
            >
              <span class='grow'>退出登录</span>
              <Icon name='logout' size={20} />
            </button>
          )}
        </div>
      </Scroll>
    </div>
  )
}
