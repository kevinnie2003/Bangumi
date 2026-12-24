/** 章节格子 */
import { useState } from 'preact/hooks'
import type { MarkedEpisode } from '../lib/api'
import { episodeLabel } from '../lib/api'
import { isAired, markEpisodes, markUntil } from '../lib/collect'
import { today } from '../lib/format'
import { push } from '../lib/router'
import { settings } from '../lib/settings'
import type { EpisodeStatus } from '../lib/types'
import { requireLogin } from './composer'
import { showMenu, toastError } from './overlay'

const PAGE_SIZE = 100

const GROUPS = ['', 'SP', 'OP', 'ED', 'PV', 'MAD', '其他']

export function showEpisodeMenu(
  subjectId: number,
  marks: MarkedEpisode[],
  { episode, status }: MarkedEpisode,
  canMark: boolean
) {
  const mark = (next: EpisodeStatus) => () => {
    if (requireLogin()) markEpisodes(subjectId, [episode.id], next).catch(toastError)
  }
  const until = () => {
    if (requireLogin()) markUntil(subjectId, marks, episode).catch(toastError)
  }
  const { id, nameCN, name, airdate, duration, comment } = episode
  showMenu(
    [
      canMark && status !== 2 && { label: '看过', icon: 'check', onSelect: mark(2) },
      canMark &&
        episode.type === 0 && {
          label: `看到第 ${episode.sort} 话`,
          icon: 'check-circle',
          onSelect: until
        },
      canMark && status !== 1 && { label: '想看', icon: 'heart-outline', onSelect: mark(1) },
      canMark && status !== 3 && { label: '抛弃', icon: 'close', onSelect: mark(3) },
      canMark && status !== 0 && { label: '撤销标记', icon: 'minus', onSelect: mark(0) },
      {
        label: `本集讨论 (${comment})`,
        icon: 'message',
        onSelect: () =>
          push('Topic', { kind: 'ep', id, title: `${episodeLabel(episode)} ${nameCN || name}` })
      }
    ],
    <>
      {episodeLabel(episode)} {nameCN || name}
      <div class='sub small'>{[airdate, duration].filter(Boolean).join(' · ')}</div>
    </>
  )
}

interface Props {
  subjectId: number
  marks: MarkedEpisode[]
  canMark: boolean
}

export function EpisodeGrid({ subjectId, marks, canMark }: Props) {
  const main = marks.filter(({ episode }) => episode.type === 0)
  const pageCount = Math.ceil(main.length / PAGE_SIZE)
  const [page, setPage] = useState(() => {
    const next = main.findIndex(({ status }) => status === 0 || status === 1)
    return next < 0 ? 0 : Math.floor(next / PAGE_SIZE)
  })
  const maxComment = Math.max(1, ...main.map(({ episode }) => episode.comment))
  const date = today()

  const renderCell = (mark: MarkedEpisode) => {
    const { episode, status } = mark
    const state =
      ['', 'wish', 'done', 'dropped'][status] ||
      (episode.airdate === date ? 'today' : isAired(episode) ? 'aired' : 'pending')
    return (
      <button
        key={episode.id}
        class='episode'
        data-state={state}
        onClick={event => {
          event.stopPropagation()
          showEpisodeMenu(subjectId, marks, mark, canMark)
        }}
      >
        {episode.sort}
        {settings.value.hasHeat && (
          <i style={{ opacity: Math.min(1, episode.comment / maxComment) }} />
        )}
      </button>
    )
  }

  return (
    <div class='episodes'>
      {pageCount > 1 && (
        <div class='pills episode-pages'>
          {Array.from({ length: pageCount }, (_, index) => {
            const items = main.slice(index * PAGE_SIZE, (index + 1) * PAGE_SIZE)
            return (
              <button
                key={index}
                class='pill'
                data-active={index === page}
                onClick={() => setPage(index)}
              >
                {items[0].episode.sort}-{items[items.length - 1].episode.sort}
              </button>
            )
          })}
        </div>
      )}
      <div class='episode-grid'>
        {main.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(renderCell)}
      </div>
      {GROUPS.map((label, type) => {
        const items = type ? marks.filter(({ episode }) => episode.type === type) : []
        return (
          items.length > 0 && (
            <div key={type} class='episode-grid'>
              <span class='episode-group'>{label}</span>
              {items.slice(0, 40).map(renderCell)}
            </div>
          )
        )
      })}
    </div>
  )
}
