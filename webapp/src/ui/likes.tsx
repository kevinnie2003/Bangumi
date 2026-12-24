/** 贴贴: 选择表情并更新列表 */
import { submitLike, type LikeKind } from '../lib/api'
import { REACTION_VALUES, reactionUrl, SAY_REACTION_VALUES } from '../lib/emoji'
import { me } from '../lib/session'
import type { Reaction } from '../lib/types'
import { requireLogin } from './composer'
import { openOverlay, Sheet, toastError } from './overlay'

/** 每人对同一内容只有一个贴贴, 再次选择同一个为取消 */
export function toggleReaction(list: Reaction[] = [], value: number): Reaction[] {
  const user = me.value!
  const isSelected = list.some(
    item => item.value === value && item.users.some(({ id }) => id === user.id)
  )
  const others = list.map(item => ({
    ...item,
    users: item.users.filter(({ id }) => id !== user.id)
  }))
  if (isSelected) return others.filter(item => item.users.length)
  const target = others.find(item => item.value === value)
  const added = { value, users: [...(target?.users || []), user] }
  return [...others.filter(item => item !== target && item.users.length), added]
}

interface LikeTarget {
  kind: LikeKind
  /** 帖子、章节、条目的 ID */
  mainId: number
  id: number
  reactions?: Reaction[]
  update: (reactions: Reaction[]) => void
}

async function like({ kind, mainId, id, reactions, update }: LikeTarget, value: number) {
  update(toggleReaction(reactions, value))
  try {
    await submitLike(kind, mainId, id, value)
  } catch (error) {
    update(reactions || [])
    toastError(error)
  }
}

/** 未指定表情时打开选择面板 */
export function react(target: LikeTarget, value?: number) {
  if (!requireLogin()) return
  if (value !== undefined) {
    like(target, value)
    return
  }
  const values = target.kind === 'say' ? SAY_REACTION_VALUES : REACTION_VALUES
  openOverlay(onClose => (
    <Sheet title='贴贴' onClose={onClose}>
      {close => (
        <div class='reaction-grid'>
          {values.map(item => (
            <button
              key={item}
              onClick={() => {
                close()
                like(target, item)
              }}
            >
              <img src={reactionUrl(item)} alt='' width='24' height='24' />
            </button>
          ))}
        </div>
      )}
    </Sheet>
  ))
}
