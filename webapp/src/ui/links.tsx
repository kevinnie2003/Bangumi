/** 播放平台与其他站点的链接 */
import { jumpsOf, resolveJump, type JumpTarget } from '../lib/jumps'
import { useSites } from '../lib/onair'
import { push } from '../lib/router'
import { Icon } from './icon'
import { openOverlay, Sheet } from './overlay'

const open = (url: string) => window.open(url, '_blank', 'noopener')

export function LinkPills({ target, onOpen }: { target: JumpTarget; onOpen?: () => void }) {
  const sites = useSites(target.id)
  const items = [
    ...sites
      .sort((a, b) => Number(b.isStream) - Number(a.isStream))
      .map(({ site, title, url, isStream }) => ({ key: site, title, url, isStream })),
    ...jumpsOf(target.type).map(jump => ({
      key: jump.id,
      title: jump.title,
      url: resolveJump(jump, target),
      isStream: false
    }))
  ]
  return (
    <>
      {items.map(({ key, title, url, isStream }) => (
        <button
          key={key}
          class='pill'
          data-active={isStream}
          onClick={() => {
            onOpen?.()
            open(url)
          }}
        >
          {isStream && <Icon name='play' size={16} />} {title}
        </button>
      ))}
      <button
        class='pill'
        onClick={() => {
          onOpen?.()
          push('Jumps')
        }}
      >
        <Icon name='settings' size={16} /> 管理
      </button>
    </>
  )
}

export const showLinks = (target: JumpTarget) =>
  openOverlay(onClose => (
    <Sheet title='播放与跳转' onClose={onClose}>
      {close => (
        <div class='sheet-body wrap-pills'>
          <LinkPills target={target} onOpen={close} />
        </div>
      )}
    </Sheet>
  ))
