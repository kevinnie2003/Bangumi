/** 小圣杯行情 */
import { useState } from 'preact/hooks'
import { decode } from '../lib/format'
import { useInfinite, useQuery } from '../lib/query'
import { push } from '../lib/router'
import {
  fetchChara,
  fetchCharas,
  fetchDepth,
  fetchPrices,
  iconOf,
  money,
  type Chara,
  type CharaList,
  type Order
} from '../lib/tinygrail'
import { Counts } from '../ui/items'
import { Empty, Header, IconButton, Section, Status } from '../ui/common'
import { Avatar } from '../ui/image'
import { Pager } from '../ui/pager'
import { Scroll } from '../ui/scroll'
import { InfiniteList } from './subject-lists'

const TABS: { label: string; list: CharaList }[] = [
  { label: '市值', list: 'mvc' },
  { label: '涨幅', list: 'mrc' },
  { label: '跌幅', list: 'mfc' },
  { label: '股息', list: 'msrc' },
  { label: 'ICO', list: 'mvi' }
]

const openSite = () => window.open('https://tinygrail.com', '_blank', 'noopener')

export const Tinygrail = () => (
  <div class='screen'>
    <Header
      title='小圣杯'
      right={<IconButton name='external' label='打开小圣杯网站' onClick={openSite} />}
    />
    <Pager tabs={TABS.map(({ label }) => label)}>
      {index => <CharaItems list={TABS[index].list} />}
    </Pager>
  </div>
)

const percent = (value: number) => `${value > 0 ? '+' : ''}${(value * 100).toFixed(2)}%`

const Fluctuation = ({ value }: { value: number }) => (
  <span class='tag fluctuation' data-sign={Math.sign(value)}>
    {percent(value)}
  </span>
)

function CharaItems({ list }: { list: CharaList }) {
  const query = useInfinite<Chara & { id: number }>(
    `tinygrail|${list}`,
    offset => fetchCharas(list, offset),
    { ttl: 5 * 60 * 1000 }
  )
  return (
    <InfiniteList query={query}>
      {(item: Chara & { id: number }) => (
        <div
          key={item.id}
          class='item'
          onClick={() => push('TinygrailChara', { id: item.id, title: decode(item.Name) })}
        >
          <Avatar src={iconOf(item.Icon)} size={44} />
          <div class='item-body'>
            <span class='title'>
              {decode(item.Name)} {item.Level > 0 && <small>lv{item.Level}</small>}
            </span>
            <p class='sub small'>
              {list === 'mvi'
                ? `已筹 ₵${money(item.Total)} · ${item.Users || 0} 人参与`
                : `市值 ₵${money(item.MarketValue)} · 股息 ${item.Rate.toFixed(2)}`}
            </p>
          </div>
          {list !== 'mvi' && (
            <div class='chara-price'>
              <strong>₵{item.Current.toFixed(2)}</strong>
              <Fluctuation value={item.Fluctuation} />
            </div>
          )}
        </div>
      )}
    </InfiniteList>
  )
}

const TTL = { ttl: 5 * 60 * 1000 }

export function TinygrailChara({ id, title }: { id: number; title: string }) {
  const chara = useQuery(`tinygrail-chara|${id}`, () => fetchChara(id), TTL)
  const isListed = !!chara.data
  const prices = useQuery(`tinygrail-prices|${id}`, () => fetchPrices(id), {
    ...TTL,
    enabled: isListed
  })
  const depth = useQuery(`tinygrail-depth|${id}`, () => fetchDepth(id), {
    ...TTL,
    enabled: isListed
  })
  const { data } = chara

  return (
    <div class='screen'>
      <Header
        title={<span>{title}</span>}
        right={
          <IconButton
            name='account'
            label='角色页面'
            onClick={() => push('Mono', { kind: 'character', id, title })}
          />
        }
      />
      <Scroll onRefresh={() => Promise.all([chara.refresh(), prices.refresh(), depth.refresh()])}>
        <Status {...chara} />
        {data === null && <Empty>还没有在小圣杯上市</Empty>}
        {data && (
          <>
            <div class='row gap chara-head'>
              <Avatar src={iconOf(data.Icon)} size={64} />
              <div class='grow'>
                <strong class='chara-current'>₵{data.Current.toFixed(2)}</strong>{' '}
                <Fluctuation value={data.Fluctuation} />
                <p class='sub small'>
                  lv{data.Level} · {data.Stars} 星 · 第 {data.Rank} 名
                </p>
              </div>
            </div>
            <Counts
              items={[
                ['市值', data.MarketValue],
                ['流通', data.Total],
                ['献祭', data.Sacrifices]
              ]}
            />
            {!!prices.data && prices.data.length > 1 && (
              <Section title='近三个月价格'>
                <PriceLine points={prices.data} />
              </Section>
            )}
            {depth.data && (
              <Section title='挂单'>
                <div class='depth'>
                  <Orders title='买入' orders={depth.data.Bids} />
                  <Orders title='卖出' orders={depth.data.Asks} />
                </div>
              </Section>
            )}
            <p class='sub small state-note'>
              这里只显示行情, 买卖和献祭请在
              <a onClick={openSite}>小圣杯网站</a>操作
            </p>
          </>
        )}
      </Scroll>
    </div>
  )
}

const Orders = ({ title, orders }: { title: string; orders: Order[] }) => (
  <div>
    <p class='sub small'>{title}</p>
    {orders.slice(0, 8).map(({ Price, Amount }, index) => (
      <p key={index} class='row'>
        <span class='grow'>₵{Price}</span>
        <span class='sub'>{Amount}</span>
      </p>
    ))}
    {!orders.length && <p class='sub'>没有挂单</p>}
  </div>
)

const WIDTH = 320
const HEIGHT = 110
const PADDING = 6

/** 按住或移动指针时显示当天价格 */
function PriceLine({ points }: { points: { date: string; price: number }[] }) {
  const [active, setActive] = useState<number | null>(null)
  const values = points.map(({ price }) => price)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const last = points.length - 1
  const x = (index: number) => index / last
  const y = (price: number) =>
    high === low
      ? HEIGHT / 2
      : HEIGHT - PADDING - ((price - low) / (high - low)) * (HEIGHT - PADDING * 2)
  const current = points[active ?? last]

  return (
    <figure class='price-line'>
      <p class='row'>
        <strong class='grow'>₵{current.price.toFixed(2)}</strong>
        <span class='sub small'>{current.date}</span>
      </p>
      <div
        class='price-plot'
        onPointerMove={event => {
          const { left, width } = event.currentTarget.getBoundingClientRect()
          const ratio = (event.clientX - left) / width
          setActive(Math.round(Math.min(1, Math.max(0, ratio)) * last))
        }}
        onPointerLeave={() => setActive(null)}
        onPointerCancel={() => setActive(null)}
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio='none'
          role='img'
          aria-label={`近三个月价格, 最低 ${low}, 最高 ${high}, 最近 ${values[last]}`}
        >
          <polyline
            points={points
              .map(({ price }, index) => `${x(index) * WIDTH},${y(price).toFixed(1)}`)
              .join(' ')}
            vector-effect='non-scaling-stroke'
          />
        </svg>
        {active !== null && <i class='price-cross' style={{ left: `${x(active) * 100}%` }} />}
        <i
          class='price-dot'
          style={{ left: `${x(active ?? last) * 100}%`, top: y(current.price) }}
        />
      </div>
      <figcaption class='row sub small'>
        <span>{points[0].date}</span>
        <span class='grow center'>
          最低 ₵{low.toFixed(2)} · 最高 ₵{high.toFixed(2)}
        </span>
        <span>{points[last].date}</span>
      </figcaption>
    </figure>
  )
}
