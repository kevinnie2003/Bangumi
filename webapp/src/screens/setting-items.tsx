/** 设置页共用的行 */
import type { ComponentChildren } from 'preact'
import { setSetting, settings, type Settings } from '../lib/settings'
import { Segments, Switch, type Option } from '../ui/common'
import { Icon } from '../ui/icon'
import { showMenu } from '../ui/overlay'

type KeysOf<T> = {
  [K in keyof Settings]: Settings[K] extends T ? K : never
}[keyof Settings]

export const Group = ({
  title,
  note,
  children
}: {
  title?: string
  note?: string
  children: ComponentChildren
}) => (
  <>
    {title && <h3 class='setting-title'>{title}</h3>}
    <div class='setting-group'>{children}</div>
    {note && <p class='setting-note'>{note}</p>}
  </>
)

export const Row = ({
  label,
  note,
  children
}: {
  label: ComponentChildren
  note?: ComponentChildren
  children?: ComponentChildren
}) => (
  <div class='row gap setting'>
    <div class='grow'>
      <div>{label}</div>
      {note && <p class='sub small'>{note}</p>}
    </div>
    {children}
  </div>
)

export const Toggle = ({
  name,
  label,
  note
}: {
  name: KeysOf<boolean>
  label: string
  note?: string
}) => (
  <Row label={label} note={note}>
    <Switch label={label} isOn={settings.value[name]} onChange={value => setSetting(name, value)} />
  </Row>
)

/** 进入下一级页面或执行操作 */
export const Link = ({
  label,
  note,
  value,
  isDanger,
  onSelect
}: {
  label: string
  note?: string
  value?: ComponentChildren
  isDanger?: boolean
  onSelect: () => void
}) => (
  <button class={`row gap setting ${isDanger ? 'danger' : ''}`} onClick={onSelect}>
    <span class='grow'>
      <span>{label}</span>
      {note && <p class='sub small'>{note}</p>}
    </span>
    {value && <span class='sub small'>{value}</span>}
    <Icon name='right' size={20} class='sub' />
  </button>
)

/** 选项不多时直接排列 */
export function Choice<K extends keyof Settings>({
  name,
  label,
  options
}: {
  name: K
  label: string
  options: Option<Settings[K]>[]
}) {
  return (
    <div class='setting'>
      <p class='setting-label'>{label}</p>
      <Segments
        options={options}
        value={settings.value[name]}
        onChange={value => setSetting(name, value)}
      />
    </div>
  )
}

/** 选项较多时在菜单中选择 */
export function Select<K extends keyof Settings>({
  name,
  label,
  note,
  options
}: {
  name: K
  label: string
  note?: string
  options: Option<Settings[K]>[]
}) {
  const value = settings.value[name]
  return (
    <Link
      label={label}
      note={note}
      value={options.find(option => option.value === value)?.label}
      onSelect={() =>
        showMenu(
          options.map(option => ({
            label: option.label,
            isActive: option.value === value,
            onSelect: () => setSetting(name, option.value)
          })),
          label
        )
      }
    />
  )
}
