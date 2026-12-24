/** 收藏与进度的修改: 先更新界面, 失败时恢复 */
import {
  fetchAllCollections,
  fetchInterest,
  fetchMarkedEpisodes,
  removeInterest,
  saveBookProgress,
  saveEpisodes,
  saveInterest,
  type InterestInput,
  type MarkedEpisode
} from './api'
import { today } from './format'
import { invalidate, mutate, peek } from './query'
import { me } from './session'
import type {
  Collected,
  CollectionType,
  Episode,
  EpisodeStatus,
  Interest,
  SubjectType
} from './types'

/** 进度页包含的条目类型 */
export const DOING_TYPES: SubjectType[] = [2, 1, 6, 4]

export const doingKey = (type: SubjectType) => `doing|${type}`
export const marksKey = (id: number) => `marks|${id}`
export const interestKey = (id: number) => `interest|${id}`

/** 备用接口不返回进度, 沿用已有的 */
export const fetchDoing = async (type: SubjectType) => {
  const list = await fetchAllCollections(me.value!.username, type, 3)
  const known = new Map(peek<Collected[]>(doingKey(type))?.map(item => [item.subject.id, item]))
  return list.map(item => {
    const { epStatus, volStatus } = known.get(item.subject.id) || item
    return item.epStatus < 0 ? { ...item, epStatus, volStatus } : item
  })
}

export { fetchInterest, fetchMarkedEpisodes }

const now = () => Math.floor(Date.now() / 1000)

function updateDoing(id: number, patch: (item: Collected) => Collected) {
  DOING_TYPES.forEach(type =>
    mutate<Collected[]>(doingKey(type), list =>
      list.map(item => (item.subject.id === id ? patch(item) : item))
    )
  )
}

const setProgress = (id: number, progress: Partial<Pick<Interest, 'epStatus' | 'volStatus'>>) => {
  updateDoing(id, item => ({ ...item, ...progress, updatedAt: now() }))
  mutate<Interest | null>(interestKey(id), interest => interest && { ...interest, ...progress })
}

export const watchedCount = (marks: MarkedEpisode[]) =>
  marks.filter(({ episode, status }) => episode.type === 0 && status === 2).length

/** 标记章节 */
export async function markEpisodes(id: number, episodeIds: number[], status: EpisodeStatus) {
  const previous = peek<MarkedEpisode[]>(marksKey(id))
  const apply = (marks: MarkedEpisode[]) => {
    mutate<MarkedEpisode[]>(marksKey(id), () => marks)
    setProgress(id, { epStatus: watchedCount(marks) })
  }
  if (previous) {
    const targets = new Set(episodeIds)
    apply(previous.map(mark => (targets.has(mark.episode.id) ? { ...mark, status } : mark)))
  }
  try {
    await saveEpisodes(id, episodeIds, status)
  } catch (error) {
    if (previous) apply(previous)
    throw error
  }
}

/** 到指定章节为止的本篇全部标为看过 */
export function markUntil(id: number, marks: MarkedEpisode[], target: Episode) {
  const ids = marks
    .filter(
      ({ episode, status }) => episode.type === 0 && episode.sort <= target.sort && status !== 2
    )
    .map(({ episode }) => episode.id)
  return ids.length ? markEpisodes(id, ids, 2) : Promise.resolve()
}

/** 已放送的本篇全部标为看过 */
export async function completeEpisodes(id: number) {
  const marks = peek<MarkedEpisode[]>(marksKey(id)) || (await fetchMarkedEpisodes(id))
  const last = marks.filter(({ episode }) => episode.type === 0 && isAired(episode)).pop()
  if (last) await markUntil(id, marks, last.episode)
}

/** 下一个要看的本篇 */
export const nextEpisode = (marks?: MarkedEpisode[]) =>
  marks?.find(({ episode, status }) => episode.type === 0 && status !== 2 && status !== 3)?.episode

export const isAired = ({ airdate }: Episode) => !airdate || airdate <= today()

export async function setBookProgress(
  id: number,
  progress: { epStatus?: number; volStatus?: number }
) {
  const previous = peek<Interest | null>(interestKey(id)) || findDoing(id)
  setProgress(id, progress)
  try {
    await saveBookProgress(id, {
      ...(progress.epStatus !== undefined && { ep_status: progress.epStatus }),
      ...(progress.volStatus !== undefined && { vol_status: progress.volStatus })
    })
  } catch (error) {
    if (previous) setProgress(id, { epStatus: previous.epStatus, volStatus: previous.volStatus })
    throw error
  }
}

/** 在看列表中的收藏信息 */
export const findDoing = (id: number) =>
  DOING_TYPES.flatMap(type => peek<Collected[]>(doingKey(type)) || []).find(
    item => item.subject.id === id
  )

export async function updateInterest(id: number, input: InterestInput & { type: CollectionType }) {
  await saveInterest(id, input)
  const interest: Interest = {
    epStatus: 0,
    volStatus: 0,
    ...peek<Interest | null>(interestKey(id)),
    type: input.type,
    rate: input.rate || 0,
    comment: input.comment || '',
    tags: input.tags || [],
    private: !!input.private,
    updatedAt: now()
  }
  mutate<Interest | null>(interestKey(id), () => interest)
  if (input.type === 3 && findDoing(id)) {
    updateDoing(id, item => ({ ...item, ...interest }))
  } else {
    DOING_TYPES.forEach(type =>
      mutate<Collected[]>(doingKey(type), list => list.filter(item => item.subject.id !== id))
    )
  }
  refreshCollections(id)
}

export async function deleteInterest(id: number) {
  await removeInterest(id)
  mutate<Interest | null>(interestKey(id), () => null)
  DOING_TYPES.forEach(type =>
    mutate<Collected[]>(doingKey(type), list => list.filter(item => item.subject.id !== id))
  )
  refreshCollections(id)
}

function refreshCollections(id: number) {
  invalidate('doing|')
  invalidate(marksKey(id))
  invalidate(`collections|${me.value?.username}`)
  invalidate(`all-collections|${me.value?.username}`)
}
