/** 调整顺序与显隐: 条目页版块、发现页菜单、跳转站点 */
import { useState } from 'preact/hooks'
import { jumpConfig, PRESETS, type Jump } from '../lib/jumps'
import { DEFAULTS, setSetting, settings, SUBJECT_BLOCKS, subjectBlocks } from '../lib/settings'
import { SUBJECT_TYPES } from '../lib/format'
import type { SubjectType } from '../lib/types'
import { Header, IconButton, Switch } from '../ui/common'
import { Icon } from '../ui/icon'
import { openOverlay, Sheet } from '../ui/overlay'
import { Scroll } from '../ui/scroll'
import { MENU } from './menu'
import { Group, Row } from './setting-items'

const move = <T,>(items: T[], index: number, offset: number) => {
  const next = [...items]
  const [item] = next.splice(index, 1)
  next.splice(index + offset, 0, item)
  return next
}

/** 上移与下移 */
const Mover = ({
  index,
  count,
  label,
  onMove
}: {
  index: number
  count: number
  label: string
  onMove: (offset: number) => void
}) => (
  <span class='mover'>
    <button aria-label={`上移 ${label}`} disabled={index === 0} onClick={() => onMove(-1)}>
      <Icon name='up' size={22} />
    </button>
    <button aria-label={`下移 ${label}`} disabled={index === count - 1} onClick={() => onMove(1)}>
      <Icon name='down' size={22} />
    </button>
  </span>
)

const Reset = ({ onClick }: { onClick: () => void }) => (
  <button class='pill header-pill' onClick={onClick}>
    恢复默认
  </button>
)

export function SubjectLayout() {
  const order = subjectBlocks.value
  const { subjectHidden } = settings.value
  const reset = () => {
    setSetting('subjectOrder', DEFAULTS.subjectOrder)
    setSetting('subjectHidden', DEFAULTS.subjectHidden)
  }
  return (
    <div class='screen'>
      <Header title='条目页版块' right={<Reset onClick={reset} />} />
      <Scroll>
        <Group>
          {order.map((key, index) => {
            const { label } = SUBJECT_BLOCKS.find(item => item.key === key)!
            const isShown = !subjectHidden.includes(key)
            return (
              <Row key={key} label={label}>
                <Mover
                  index={index}
                  count={order.length}
                  label={label}
                  onMove={offset => setSetting('subjectOrder', move(order, index, offset))}
                />
                <Switch
                  label={`显示${label}`}
                  isOn={isShown}
                  onChange={value =>
                    setSetting(
                      'subjectHidden',
                      value ? subjectHidden.filter(item => item !== key) : [...subjectHidden, key]
                    )
                  }
                />
              </Row>
            )
          })}
        </Group>
      </Scroll>
    </div>
  )
}

export function MenuLayout() {
  const { menu } = settings.value
  const shown = menu.flatMap(key => MENU.find(item => item.key === key) || [])
  const hidden = MENU.filter(({ key }) => !menu.includes(key))
  const save = (items: typeof shown) =>
    setSetting(
      'menu',
      items.map(({ key }) => key)
    )
  return (
    <div class='screen'>
      <Header
        title='发现页菜单'
        right={<Reset onClick={() => setSetting('menu', DEFAULTS.menu)} />}
      />
      <Scroll>
        <Group title='显示'>
          {shown.map((item, index) => (
            <Row key={item.key} label={<MenuLabel {...item} />}>
              <Mover
                index={index}
                count={shown.length}
                label={item.label}
                onMove={offset => save(move(shown, index, offset))}
              />
              <Switch
                label={`显示${item.label}`}
                isOn
                onChange={() => save(shown.filter(({ key }) => key !== item.key))}
              />
            </Row>
          ))}
        </Group>
        <Group title='不显示'>
          {hidden.map(item => (
            <Row key={item.key} label={<MenuLabel {...item} />}>
              <Switch
                label={`显示${item.label}`}
                isOn={false}
                onChange={() => save([...shown, item])}
              />
            </Row>
          ))}
        </Group>
      </Scroll>
    </div>
  )
}

const MenuLabel = ({ icon, label }: Pick<(typeof MENU)[number], 'icon' | 'label'>) => (
  <span class='row gap'>
    <Icon name={icon} size={20} class='sub' /> {label}
  </span>
)

export function Jumps() {
  const { hidden, custom } = jumpConfig.value
  const toggle = (id: string, isOn: boolean) =>
    (jumpConfig.value = {
      custom,
      hidden: isOn ? hidden.filter(item => item !== id) : [...hidden, id]
    })
  const edit = (jump?: Jump) => openOverlay(close => <JumpEditor jump={jump} onClose={close} />)

  return (
    <div class='screen'>
      <Header
        title='播放与跳转'
        right={<IconButton name='plus' label='添加站点' onClick={() => edit()} />}
      />
      <Scroll>
        <Group
          title='自己添加的'
          note='网址中可以使用 [CN] 中文名、[JP] 原名、[ID] 条目 ID, 打开时会自动替换'
        >
          {custom.map(jump => (
            <Row key={jump.id} label={jump.title} note={<span class='clamp-1'>{jump.url}</span>}>
              <IconButton
                name='pencil'
                label={`编辑 ${jump.title}`}
                size={20}
                onClick={() => edit(jump)}
              />
            </Row>
          ))}
          <button class='row gap setting' onClick={() => edit()}>
            <Icon name='plus' size={20} class='main' />
            <span class='main'>添加站点</span>
          </button>
        </Group>
        <Group title='预设' note='条目的正版播放平台来自公开数据, 不在这里列出'>
          {PRESETS.map(({ id, title, types }) => (
            <Row key={id} label={title} note={typesLabel(types)}>
              <Switch
                label={title}
                isOn={!hidden.includes(id)}
                onChange={value => toggle(id, value)}
              />
            </Row>
          ))}
        </Group>
      </Scroll>
    </div>
  )
}

const typesLabel = (types: SubjectType[]) =>
  SUBJECT_TYPES.filter(({ type }) => types.includes(type))
    .map(({ label }) => label)
    .join('、')

function JumpEditor({ jump, onClose }: { jump?: Jump; onClose: () => void }) {
  const [title, setTitle] = useState(jump?.title || '')
  const [url, setUrl] = useState(jump?.url || 'https://')
  const [types, setTypes] = useState<SubjectType[]>(jump?.types || [2])
  const isValid = !!title.trim() && /^https?:\/\/[^\s/]+\.\S+/.test(url.trim()) && types.length > 0
  const { hidden, custom } = jumpConfig.value

  return (
    <Sheet title={jump ? '编辑站点' : '添加站点'} onClose={onClose}>
      {close => (
        <div class='sheet-body manage'>
          <input
            class='field'
            data-follow-keyboard
            maxLength={16}
            placeholder='名称'
            value={title}
            onInput={event => setTitle(event.currentTarget.value)}
          />
          <textarea
            class='field'
            data-follow-keyboard
            rows={3}
            autocapitalize='off'
            autocorrect='off'
            spellcheck={false}
            placeholder='https://example.com/search?q=[CN]'
            value={url}
            onInput={event => setUrl(event.currentTarget.value)}
          />
          <div class='wrap-pills'>
            {SUBJECT_TYPES.map(({ type, label }) => (
              <button
                key={type}
                class='pill'
                data-active={types.includes(type)}
                onClick={() =>
                  setTypes(
                    types.includes(type) ? types.filter(item => item !== type) : [...types, type]
                  )
                }
              >
                {label}
              </button>
            ))}
          </div>
          <div class='row gap'>
            {jump && (
              <button
                class='button'
                onClick={() => {
                  jumpConfig.value = { hidden, custom: custom.filter(({ id }) => id !== jump.id) }
                  close()
                }}
              >
                删除
              </button>
            )}
            <span class='grow' />
            <button
              class='button button-main'
              disabled={!isValid}
              onClick={() => {
                const next: Jump = {
                  id: jump?.id || `custom-${Date.now()}`,
                  title: title.trim(),
                  url: url.trim(),
                  types
                }
                jumpConfig.value = {
                  hidden,
                  custom: jump
                    ? custom.map(item => (item.id === jump.id ? next : item))
                    : [...custom, next]
                }
                close()
              }}
            >
              保存
            </button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
