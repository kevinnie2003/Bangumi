/** 设置 */
import { useState } from 'preact/hooks'
import { blocks } from '../lib/blocks'
import { SUBJECT_TYPES } from '../lib/format'
import { clearQueries } from '../lib/query'
import { popToRoot, push, TAB_KEYS } from '../lib/router'
import { logout, me, session } from '../lib/session'
import { setSetting, settings } from '../lib/settings'
import { clearCache } from '../lib/store'
import { Header, Switch } from '../ui/common'
import { Icon } from '../ui/icon'
import { Avatar } from '../ui/image'
import { confirm, openOverlay, Sheet, toast } from '../ui/overlay'
import { Scroll } from '../ui/scroll'
import { MENU } from './menu'
import { Choice, Group, Link, Row, Select, Toggle } from './setting-items'

const TAB_LABELS: Record<(typeof TAB_KEYS)[number], string> = {
  discovery: '发现',
  timeline: '时间胶囊',
  home: '进度',
  rakuen: '超展开',
  user: '时光机'
}

const openPage = (path: string) => window.open(`https://bgm.tv/${path}`, '_blank', 'noopener')

export function Settings() {
  const user = me.value
  const { hiddenTabs, homeLayout, isGrid, trendingTypes, baiduAppId, baiduKey, isPureBlack } =
    settings.value
  const { users, groups, words } = blocks.value

  return (
    <div class='screen'>
      <Header title='设置' />
      <Scroll>
        <Group>
          {user && (
            <Row
              label={user.nickname}
              note={session.value.isExpired ? '登录已过期' : `@${user.username}`}
            >
              <Avatar src={user.avatar.medium} size={36} />
            </Row>
          )}
          {(!user || session.value.isExpired) && (
            <button class='row gap setting' onClick={() => push('Login')}>
              <span class='grow main'>登录</span>
              <Icon name='right' size={20} class='sub' />
            </button>
          )}
          {user && (
            <Link
              label='修改头像、签名与资料'
              note='在 bgm.tv 网页中操作'
              onSelect={() => openPage('settings')}
            />
          )}
          {user && (
            <Link
              label='隐私设置'
              note='在 bgm.tv 网页中操作'
              onSelect={() => openPage('settings/privacy')}
            />
          )}
        </Group>

        <Group title='外观'>
          <Choice
            name='theme'
            label='主题'
            options={[
              { value: 'system', label: '跟随系统' },
              { value: 'light', label: '浅色' },
              { value: 'dark', label: '深色' }
            ]}
          />
          <Toggle
            name='isPureBlack'
            label='深色主题使用纯黑'
            note={isPureBlack ? '适合 OLED 屏幕' : '使用深灰背景'}
          />
          <Toggle name='isLogoToggle' label='点按顶部标志切换主题' />
          <Select
            name='fontScale'
            label='字号'
            options={[85, 92, 100, 108, 116, 125].map(value => ({ value, label: `${value}%` }))}
          />
          <Choice
            name='coverRadius'
            label='封面圆角'
            options={[
              { value: 'small', label: '小' },
              { value: 'medium', label: '中' },
              { value: 'large', label: '大' }
            ]}
          />
          <Toggle name='isAvatarRound' label='圆形头像' />
          <Toggle name='isOriginalFirst' label='优先显示原名' note='条目、角色与人物显示原名' />
          <Toggle name='isScoreHidden' label='隐藏评分' note='不显示条目的评分与排名' />
          <Toggle name='hasReactions' label='显示贴贴' />
        </Group>

        <Group title='底栏'>
          <Select
            name='initialTab'
            label='启动页'
            note='下次打开 App 时显示的页面'
            options={TAB_KEYS.filter(key => !hiddenTabs.includes(key)).map(key => ({
              value: key,
              label: TAB_LABELS[key]
            }))}
          />
          {(['discovery', 'timeline', 'rakuen'] as const).map(key => (
            <Row key={key} label={`显示${TAB_LABELS[key]}`}>
              <Switch
                label={`显示${TAB_LABELS[key]}`}
                isOn={!hiddenTabs.includes(key)}
                onChange={isOn => {
                  setSetting(
                    'hiddenTabs',
                    isOn ? hiddenTabs.filter(item => item !== key) : [...hiddenTabs, key]
                  )
                  if (!isOn && settings.value.initialTab === key) setSetting('initialTab', 'home')
                }}
              />
            </Row>
          ))}
        </Group>

        <Group title='进度'>
          <Choice
            name='homeLayout'
            label='布局'
            options={[
              { value: 'list', label: '列表' },
              { value: 'grid', label: '网格' }
            ]}
          />
          {homeLayout === 'list' ? (
            <Toggle name='isHomeCompact' label='紧凑列表' />
          ) : (
            <>
              <Toggle name='isGridSquare' label='方形封面' />
              <Toggle name='hasGridTitle' label='显示名称' />
            </>
          )}
          <Choice
            name='homeSort'
            label='排序'
            options={[
              { value: 'updated', label: '按最近标记' },
              { value: 'airing', label: '按放送时间' }
            ]}
          />
          <Toggle
            name='isWatchedLast'
            label='看完的排到后面'
            note='已放送的章节全部看完时, 需要先读取每部的章节'
          />
          <Toggle name='isAirTimeAlways' label='一直显示放送时间' note='关闭时只在当天显示' />
          <Toggle name='hasHomeFilter' label='显示筛选框' />
          <Toggle name='hasBook' label='显示书籍' />
          <Toggle name='hasReal' label='显示三次元' />
          <Toggle name='hasGame' label='显示游戏' />
          <Select
            name='homeShortcut'
            label='右上角的入口'
            options={MENU.map(({ key, label }) => ({ value: key, label }))}
          />
        </Group>

        <Group title='条目'>
          <Link
            label='版块顺序与显示'
            note='标签、预览图、圣地巡礼等'
            onSelect={() => push('SubjectLayout')}
          />
          <Link label='播放与跳转' note='添加自己常用的站点' onSelect={() => push('Jumps')} />
          <Toggle name='hasHeat' label='章节讨论热度' note='章节下方用颜色深浅表示讨论多少' />
          <Toggle
            name='isAutoComplete'
            label='看过时完成全部章节'
            note='把条目改为看过时, 已放送的章节也标为看过'
          />
          <Toggle name='hasCollectCount' label='显示各状态的收藏人数' />
          <Toggle name='isAliasFirst' label='详情中别名提前' />
          <Toggle name='isCommentSplit' label='吐槽按斜杠换行' note='用 / 分隔的吐槽按行显示' />
        </Group>

        <Group title='时光机'>
          <Toggle name='isGrid' label='用网格显示收藏' />
          {isGrid ? (
            <Choice
              name='gridColumns'
              label='每行个数'
              options={[
                { value: 3, label: '3' },
                { value: 4, label: '4' },
                { value: 5, label: '5' }
              ]}
            />
          ) : (
            <Select
              name='commentLines'
              label='吐槽行数'
              options={[
                { value: 0, label: '不显示' },
                { value: 1, label: '1 行' },
                { value: 3, label: '3 行' },
                { value: 6, label: '6 行' },
                { value: 99, label: '全部' }
              ]}
            />
          )}
          <Toggle name='hasUserAge' label='显示用户站龄' note='在吐槽、回复与主页中显示注册年数' />
        </Group>

        <Group title='超展开'>
          <Toggle name='hasTopicImages' label='自动显示图片' note='关闭后点按才加载正文中的图片' />
          <Link
            label='屏蔽'
            note='用户、小组、关键字与敏感条目'
            value={users.length + groups.length + words.length || ''}
            onSelect={() => push('Blocks')}
          />
        </Group>

        <Group title='发现'>
          <Link label='菜单' note='调整显示的入口与顺序' onSelect={() => push('MenuLayout')} />
          <Choice
            name='menuColumns'
            label='菜单每行个数'
            options={[
              { value: 4, label: '4' },
              { value: 5, label: '5' }
            ]}
          />
          <Toggle name='hasToday' label='显示今日放送' />
          {SUBJECT_TYPES.map(({ type, label }) => (
            <Row key={type} label={`显示热门${label}`}>
              <Switch
                label={`显示热门${label}`}
                isOn={trendingTypes.includes(type)}
                onChange={isOn =>
                  setSetting(
                    'trendingTypes',
                    isOn ? [...trendingTypes, type] : trendingTypes.filter(item => item !== type)
                  )
                }
              />
            </Row>
          ))}
        </Group>

        <Group title='其他'>
          <Link
            label='翻译'
            note='默认使用免费的 MyMemory, 可以改用自己的百度翻译账号'
            value={baiduAppId && baiduKey ? '百度翻译' : 'MyMemory'}
            onSelect={() => openOverlay(close => <TranslatorSheet onClose={close} />)}
          />
          <Link label='本地备份' note='导出收藏, 导出或恢复设置' onSelect={() => push('Backup')} />
          <Link
            label='清除缓存'
            note='不影响设置与登录状态'
            onSelect={async () => {
              await clearCache()
              clearQueries()
              toast('已清除缓存')
            }}
          />
          {user && (
            <Link
              label='退出登录'
              isDanger
              onSelect={async () => {
                if (!(await confirm('退出登录?', '退出登录'))) return
                logout()
                await clearCache()
                clearQueries()
                popToRoot()
              }}
            />
          )}
        </Group>
      </Scroll>
    </div>
  )
}

function TranslatorSheet({ onClose }: { onClose: () => void }) {
  const [appId, setAppId] = useState(settings.value.baiduAppId)
  const [key, setKey] = useState(settings.value.baiduKey)
  return (
    <Sheet title='百度翻译' onClose={onClose}>
      {close => (
        <div class='sheet-body manage'>
          <p class='sub small'>
            在百度翻译开放平台免费申请通用文本翻译后填写。密钥只保存在这台设备上, 留空则使用
            MyMemory。
          </p>
          <input
            class='field'
            data-follow-keyboard
            inputmode='numeric'
            autocomplete='off'
            placeholder='APP ID'
            value={appId}
            onInput={event => setAppId(event.currentTarget.value.trim())}
          />
          <input
            class='field'
            data-follow-keyboard
            type='password'
            autocomplete='off'
            placeholder='密钥'
            value={key}
            onInput={event => setKey(event.currentTarget.value.trim())}
          />
          <button
            class='button button-main button-wide'
            onClick={() => {
              setSetting('baiduAppId', appId)
              setSetting('baiduKey', key)
              toast('已保存')
              close()
            }}
          >
            保存
          </button>
        </div>
      )}
    </Sheet>
  )
}
