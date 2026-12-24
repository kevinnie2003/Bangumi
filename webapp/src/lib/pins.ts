/** 进度页置顶的条目 */
import { persisted } from './store'

export const pins = persisted<number[]>('pins', [])

export function togglePin(id: number) {
  const isPinned = pins.value.includes(id)
  pins.value = isPinned ? pins.value.filter(item => item !== id) : [id, ...pins.value]
  return !isPinned
}
