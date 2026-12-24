/** 标签、日志、猜你喜欢、关联系列、资讯、年鉴与全部功能 */
import {
  fetchChannelBlogs,
  fetchRecommended,
  fetchSeries,
  fetchTags,
  type SeriesItem
} from '../lib/discover'
import { compact, decode, statusLabel, SUBJECT_TYPES, timeAgo, titleOf } from '../lib/format'
import { useInfinite, useQuery } from '../lib/query'
import { push } from '../lib/router'
import { fetchNews } from '../lib/sources'
import type { SlimBlog, SubjectType } from '../lib/types'
import { Empty, Header, List, Status } from '../ui/common'
import { Icon } from '../ui/icon'
import { Cover } from '../ui/image'
import { BlogItem, SubjectItem } from '../ui/items'
import { Pager } from '../ui/pager'
import { Scroll } from '../ui/scroll'
import { MENU } from './menu'
import { InfiniteList } from './subject-lists'

const DAY = 24 * 60 * 60 * 1000

const TYPE_LABELS = SUBJECT_TYPES.map(({ label }) => label)

export const Tags = () => (
  <div class='screen'>
    <Header title='标签' />
    <Pager tabs={TYPE_LABELS}>{index => <TagList type={SUBJECT_TYPES[index].type} />}</Pager>
  </div>
)

function TagList({ type }: { type: SubjectType }) {
  const query = useInfinite<{ name: string; count: number; id?: number }>(
    `tags|${type}`,
    offset => fetchTags(type, offset),
    { ttl: DAY, idOf: item => item.name }
  )
  return (
    <Scroll onRefresh={query.refresh}>
      <div class='tags tag-cloud'>
        {query.items && (
          <List
            items={query.items}
            initial={100}
            step={100}
            hasMore={!query.isEnd}
            onEnd={query.loadMore}
          >
            {({ name, count }) => (
              <button key={name} class='tag' onClick={() => push('Browse', { type, tag: name })}>
                {decode(name)} <small>{compact(count)}</small>
              </button>
            )}
          </List>
        )}
      </div>
      <Status {...query} data={query.items} />
    </Scroll>
  )
}

export const Blogs = () => (
  <div class='screen'>
    <Header title='日志' />
    <Pager tabs={TYPE_LABELS}>{index => <BlogList type={SUBJECT_TYPES[index].type} />}</Pager>
  </div>
)

function BlogList({ type }: { type: SubjectType }) {
  const query = useInfinite<SlimBlog>(`channel-blogs|${type}`, offset =>
    fetchChannelBlogs(type, offset)
  )
  return (
    <InfiniteList query={query}>
      {(blog: SlimBlog) => <BlogItem key={blog.id} blog={blog} user={blog.user} />}
    </InfiniteList>
  )
}

const RECOMMEND_TYPES = SUBJECT_TYPES.filter(({ type }) => type !== 3)

export const Recommend = () => (
  <div class='screen'>
    <Header title='猜你喜欢' />
    <Pager tabs={RECOMMEND_TYPES.map(({ label }) => label)}>
      {index => <RecommendList type={RECOMMEND_TYPES[index].type} />}
    </Pager>
  </div>
)

function RecommendList({ type }: { type: SubjectType }) {
  const query = useQuery(`recommend|${type}`, () => fetchRecommended(type), { ttl: DAY })
  return (
    <Scroll onRefresh={query.refresh}>
      {query.isLoading && !query.data && (
        <p class='sub small state-note'>正在根据你的收藏计算, 需要几秒</p>
      )}
      {query.data && (
        <List items={query.data}>
          {({ subject, reasons }) => (
            <div key={subject.id}>
              <SubjectItem subject={subject} />
              <p class='sub small recommend-reason clamp-1'>
                因为你收藏了 {reasons.slice(0, 2).map(decode).join('、')}
                {reasons.length > 2 && ` 等 ${reasons.length} 部`}
              </p>
            </div>
          )}
        </List>
      )}
      {query.data?.length === 0 && <Empty>收藏还不够多, 暂时没有推荐</Empty>}
      <Status {...query} />
    </Scroll>
  )
}

export function Series() {
  const query = useQuery('series', fetchSeries, { ttl: DAY })
  return (
    <div class='screen'>
      <Header title='关联系列' />
      <Scroll onRefresh={query.refresh}>
        {query.isLoading && !query.data && (
          <p class='sub small state-note'>正在整理你最近的动画收藏, 可能需要十几秒</p>
        )}
        {query.data && (
          <List items={query.data} initial={6} step={6}>
            {({ id, items }) => (
              <div key={id} class='series'>
                <p class='sub small'>
                  {items.length} 部, 已收藏 {items.filter(({ status }) => status).length} 部
                </p>
                <div class='hscroll'>
                  {items.map(item => (
                    <SeriesCard key={item.id} item={item} />
                  ))}
                </div>
              </div>
            )}
          </List>
        )}
        {query.data?.length === 0 && <Empty>收藏中没有成系列的动画</Empty>}
        <Status {...query} />
      </Scroll>
    </div>
  )
}

const SeriesCard = ({ item }: { item: SeriesItem }) => (
  <button
    class='card-item'
    data-dim={!item.status}
    style={{ width: 88 }}
    onClick={() => push('Subject', { id: item.id, title: titleOf(item), cover: item.cover })}
  >
    <Cover src={item.cover} width={88} />
    <span class='title clamp-2'>{titleOf(item)}</span>
    <span class='sub'>
      {item.status ? statusLabel(item.status, 2) : `未收藏 · ${item.relation}`}
    </span>
  </button>
)

export function News() {
  const query = useQuery('news', fetchNews, { ttl: 30 * 60 * 1000 })
  return (
    <div class='screen'>
      <Header title='资讯' />
      <Scroll onRefresh={query.refresh}>
        {query.data && (
          <List items={query.data}>
            {({ id, title, summary, time }) => (
              <div key={id} class='item' onClick={() => window.open(id, '_blank', 'noopener')}>
                <div class='item-body'>
                  <span class='title'>{title}</span>
                  <p class='small clamp-3 item-info'>{summary}</p>
                  <p class='sub small'>机核{time ? ` · ${timeAgo(time)}` : ''}</p>
                </div>
              </div>
            )}
          </List>
        )}
        <Status {...query} />
      </Scroll>
    </div>
  )
}

const FIRST_YEAR = 2010

export function Yearbook() {
  const latest = new Date().getFullYear()
  return (
    <div class='screen'>
      <Header title='年鉴' />
      <Scroll>
        <p class='sub small state-note'>在浏览器中打开 bgm.tv 的年鉴页面, 当年的通常在年底发布</p>
        <div class='yearbook'>
          {Array.from({ length: latest - FIRST_YEAR + 1 }, (_, index) => latest - index).map(
            year => (
              <button
                key={year}
                onClick={() => window.open(`https://bgm.tv/award/${year}`, '_blank', 'noopener')}
              >
                <small>BEST OF</small>
                {year}
              </button>
            )
          )}
        </div>
      </Scroll>
    </div>
  )
}

export const MenuGrid = ({ keys, columns }: { keys: string[]; columns: number }) => (
  <div class='discovery-menu' style={{ '--columns': columns }}>
    {keys
      .map(key => MENU.find(item => item.key === key))
      .map(
        item =>
          item && (
            <button key={item.key} onClick={item.open}>
              <span>
                <Icon name={item.icon} size={24} />
              </span>
              {item.label}
            </button>
          )
      )}
  </div>
)

export const More = () => (
  <div class='screen'>
    <Header title='全部功能' />
    <Scroll>
      <MenuGrid keys={MENU.map(({ key }) => key).filter(key => key !== 'more')} columns={4} />
      <div class='state-note'>
        <button class='button' onClick={() => push('MenuLayout')}>
          调整发现页的菜单
        </button>
      </div>
    </Scroll>
  </div>
)
