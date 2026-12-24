/** 章节列表 */
import { fetchEpisodes, type MarkedEpisode } from '../lib/api'
import { fetchMarkedEpisodes, interestKey, isAired, marksKey } from '../lib/collect'
import { decode } from '../lib/format'
import { peek, useQuery } from '../lib/query'
import { episodeLabel } from '../lib/api'
import { push } from '../lib/router'
import type { Interest } from '../lib/types'
import { Empty, Header, IconButton, List, Status } from '../ui/common'
import { showEpisodeMenu } from '../ui/episode-grid'
import { Icon } from '../ui/icon'
import { Scroll } from '../ui/scroll'
import { useState } from 'preact/hooks'

const STATUS_LABELS = ['', '想看', '看过', '抛弃']

export function Episodes({ id, title }: { id: number; title: string }) {
  const isCollected = !!peek<Interest | null>(interestKey(id))
  const [isReversed, setIsReversed] = useState(false)
  const query = useQuery<MarkedEpisode[]>(
    isCollected ? marksKey(id) : `all-episodes|${id}`,
    async () =>
      isCollected
        ? fetchMarkedEpisodes(id)
        : (await fetchEpisodes(id)).map(episode => ({ episode, status: 0 as const })),
    { ttl: 10 * 60 * 1000 }
  )
  const marks = query.data || []
  const items = isReversed ? [...marks].reverse() : marks

  return (
    <div class='screen'>
      <Header
        title={<span>{title}</span>}
        right={<IconButton name='sort' label='倒序' onClick={() => setIsReversed(!isReversed)} />}
      />
      <Scroll onRefresh={query.refresh}>
        <List key={String(isReversed)} items={items} initial={20} step={40}>
          {mark => {
            const { episode, status } = mark
            const { nameCN, name, airdate, duration, comment } = episode
            return (
              <div
                key={episode.id}
                class='item'
                onClick={() =>
                  push('Topic', {
                    kind: 'ep',
                    id: episode.id,
                    title: `${episodeLabel(episode)} ${decode(nameCN || name)}`
                  })
                }
              >
                <i
                  class='episode-dot'
                  data-state={status ? 'done' : isAired(episode) ? 'aired' : 'pending'}
                />
                <div class='item-body'>
                  <span class='title'>
                    {episodeLabel(episode)} {decode(nameCN || name)}
                    {comment > 0 && <span class='replies'> +{comment}</span>}
                  </span>
                  {nameCN && name !== nameCN && <span class='sub small'>{decode(name)}</span>}
                  <span class='sub small'>
                    {[airdate, duration, STATUS_LABELS[status]].filter(Boolean).join(' · ')}
                  </span>
                </div>
                {isCollected && (
                  <button
                    class='icon-button'
                    aria-label='标记'
                    onClick={event => {
                      event.stopPropagation()
                      showEpisodeMenu(id, marks, mark, true)
                    }}
                  >
                    <Icon
                      name={status === 2 ? 'check-circle' : 'more-vertical'}
                      size={20}
                      class='sub'
                    />
                  </button>
                )}
              </div>
            )
          }}
        </List>
        {query.data?.length === 0 ? <Empty>还没有章节</Empty> : <Status {...query} />}
      </Scroll>
    </div>
  )
}
