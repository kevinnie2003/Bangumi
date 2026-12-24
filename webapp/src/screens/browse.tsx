/** 找条目: 用公共标签、年月与排序筛选 */
import { useState } from 'preact/hooks'
import { browseSubjects, type BrowseQuery } from '../lib/api'
import { SUBJECT_TYPES } from '../lib/format'
import { useInfinite } from '../lib/query'
import { persisted } from '../lib/store'
import type { SlimSubject, SubjectType } from '../lib/types'
import { Header, IconButton } from '../ui/common'
import { Icon } from '../ui/icon'
import { SubjectItem } from '../ui/items'
import { openOverlay, Sheet } from '../ui/overlay'
import { InfiniteList } from './subject-lists'

const PAGE_SIZE = 24

const SORTS: { value: BrowseQuery['sort']; label: string }[] = [
  { value: 'rank', label: '排名' },
  { value: 'trends', label: '热度' },
  { value: 'collects', label: '收藏数' },
  { value: 'date', label: '日期' },
  { value: 'title', label: '名称' }
]

const FACETS: Record<SubjectType, { label: string; tags: string }[]> = {
  2: [
    { label: '形式', tags: 'TV 剧场版 OVA WEB 短片 MV PV 动态漫画' },
    { label: '来源', tags: '原创 漫画改 小说改 游戏改 影视改' },
    {
      label: '题材',
      tags: '科幻 喜剧 百合 校园 惊悚 后宫 机战 悬疑 恋爱 奇幻 推理 运动 耽美 音乐 战斗 冒险 萌系 穿越 玄幻 乙女 恐怖 历史 日常 剧情 武侠 美食 职场'
    },
    { label: '地区', tags: '日本 中国 欧美 美国 韩国 法国 英国 俄罗斯 苏联 中国香港 中国台湾' },
    { label: '受众', tags: '少年向 少女向 青年向 女性向 子供向 BL GL' }
  ],
  1: [
    { label: '形式', tags: '漫画 小说 画集 系列 单行本 短篇集' },
    { label: '状态', tags: '连载中 已完结' },
    { label: '来源', tags: '原创 小说改 漫画改 动画改 游戏改' },
    {
      label: '题材',
      tags: '恋爱 奇幻 校园 战斗 科幻 百合 推理 冒险 日常 搞笑 运动 悬疑 历史 后宫 美食 机战 穿越 职场 恐怖 异世界 名著'
    },
    { label: '地区', tags: '日本 中国 美国 韩国' },
    { label: '受众', tags: '少年 青年 少女 BL GL' }
  ],
  4: [
    {
      label: '平台',
      tags: 'PC PS5 PS4 NS2 NS XSX XboxOne iOS Android Mac Linux PS3 PSV PSP 3DS NDS'
    },
    {
      label: '类型',
      tags: 'RPG ACT ADV AVG AAVG Galgame VN ARPG SRPG JRPG CRPG SLG RTS FPS TPS STG FTG PUZ MUG SIM SPG RAC Platform Sandbox Survival Roguelike Horror DBG MMORPG MOBA 卡牌对战 休闲'
    },
    { label: '其他', tags: '全年龄 同人 扩展包 GL VR' }
  ],
  6: [
    { label: '形式', tags: '电视剧 电影 综艺 纪录片 演出 特摄' },
    { label: '来源', tags: '原创 漫画改 小说改 动画改' },
    {
      label: '题材',
      tags: '剧情 动作 喜剧 科幻 犯罪 冒险 奇幻 悬疑 惊悚 爱情 推理 战争 家庭 古装 职场 历史 校园 灾难 美食 恐怖 音乐'
    },
    { label: '地区', tags: '日本 欧美 美国 英国 华语 中国 香港 台湾 韩国' }
  ],
  3: [
    { label: '形式', tags: '专辑 单曲 精选集 黑胶 CD Digital 磁带' },
    { label: '用途', tags: 'OST OP ED IN 动画 游戏 电影 电视剧' },
    { label: '类别', tags: 'JPOP 同人音乐 Arrange VOCAL Vocaloid 电子 摇滚 古典' },
    { label: '地区', tags: '日本' }
  ]
}

interface Filter {
  type: SubjectType
  sort: BrowseQuery['sort']
  year?: number
  month?: number
  /** 公共标签 */
  metas: string[]
  /** 用户标签, 不能与公共标签同时使用 */
  tag?: string
}

const last = persisted<Filter>('browse', { type: 2, sort: 'rank', metas: [] })

export function Browse({ type, tag }: { type?: SubjectType; tag?: string }) {
  const [filter, setFilter] = useState<Filter>(() =>
    tag
      ? { type: type || 2, sort: 'rank', metas: [], tag }
      : { ...last.value, ...(type && { type }) }
  )
  const change = (next: Partial<Filter>) => {
    const value = { ...filter, ...next }
    if (!value.year) value.month = undefined
    setFilter(value)
    if (!value.tag) last.value = value
  }
  const { sort, year, month, metas } = filter
  const tags = filter.tag ? [filter.tag] : metas
  const key = ['browse', filter.type, sort, year, month, filter.tag, ...metas].join('|')

  const query = useInfinite<SlimSubject>(
    key,
    offset =>
      browseSubjects({
        type: filter.type,
        sort,
        year,
        month,
        page: Math.floor(offset / PAGE_SIZE) + 1,
        ...(tags.length && { tags, tagsCat: filter.tag ? ('subject' as const) : ('meta' as const) })
      }),
    { ttl: 60 * 60 * 1000 }
  )

  const chosen: { label: string; onRemove: () => void }[] = [
    ...(year
      ? [
          {
            label: month ? `${year} 年 ${month} 月` : `${year} 年`,
            onRemove: () => change({ year: undefined })
          }
        ]
      : []),
    ...tags.map(item => ({
      label: item,
      onRemove: () =>
        change({ tag: undefined, metas: filter.tag ? [] : metas.filter(value => value !== item) })
    }))
  ]

  const openFilter = () =>
    openOverlay(close => <FilterSheet initial={filter} onChange={change} onClose={close} />)

  return (
    <div class='screen'>
      <Header
        title='找条目'
        right={<IconButton name='filter' label='筛选' onClick={openFilter} />}
      />
      <div class='pills'>
        <button class='pill' data-active onClick={openFilter}>
          {SUBJECT_TYPES.find(item => item.type === filter.type)!.label} ·{' '}
          {SORTS.find(item => item.value === sort)!.label}
          <Icon name='down' size={16} />
        </button>
        {chosen.map(({ label, onRemove }) => (
          <button key={label} class='pill' onClick={onRemove}>
            {label} <Icon name='close' size={14} />
          </button>
        ))}
        {!chosen.length && (
          <button class='pill' onClick={openFilter}>
            <Icon name='plus' size={16} /> 添加条件
          </button>
        )}
      </div>
      <InfiniteList key={key} query={query} empty='没有符合条件的条目'>
        {(subject: SlimSubject) => <SubjectItem key={subject.id} subject={subject} />}
      </InfiniteList>
    </div>
  )
}

function FilterSheet({
  initial,
  onChange,
  onClose
}: {
  initial: Filter
  onChange: (filter: Partial<Filter>) => void
  onClose: () => void
}) {
  const [filter, setFilter] = useState(initial)
  const { type, sort, year, month, metas } = filter
  const update = (next: Partial<Filter>) => setFilter({ ...filter, ...next })
  const currentYear = new Date().getFullYear() + 1

  const pick = (label: string, isActive: boolean, onClick: () => void) => (
    <button key={label} class='pill' data-active={isActive} onClick={onClick}>
      {label}
    </button>
  )
  const row = (label: string, children: unknown) => (
    <div key={label} class='filter-row'>
      <span class='sub small'>{label}</span>
      <div class='hscroll'>{children as any}</div>
    </div>
  )

  return (
    <Sheet title='筛选' onClose={onClose}>
      {close => (
        <>
          <div class='sheet-body filter'>
            {row(
              '类型',
              SUBJECT_TYPES.map(item =>
                pick(item.label, item.type === type, () =>
                  update({ type: item.type, metas: [], tag: undefined })
                )
              )
            )}
            {row(
              '排序',
              SORTS.map(item =>
                pick(item.label, item.value === sort, () => update({ sort: item.value }))
              )
            )}
            {FACETS[type].map(({ label, tags }) =>
              row(
                label,
                tags.split(' ').map(tag =>
                  pick(tag, metas.includes(tag), () =>
                    update({
                      tag: undefined,
                      metas: metas.includes(tag)
                        ? metas.filter(item => item !== tag)
                        : [...metas, tag]
                    })
                  )
                )
              )
            )}
            {row(
              '年份',
              Array.from({ length: currentYear - 1959 }, (_, index) => currentYear - index).map(
                value =>
                  pick(String(value), value === year, () =>
                    update({ year: value === year ? undefined : value, month: undefined })
                  )
              )
            )}
            {!!year &&
              row(
                '月份',
                Array.from({ length: 12 }, (_, index) => index + 1).map(value =>
                  pick(`${value} 月`, value === month, () =>
                    update({ month: value === month ? undefined : value })
                  )
                )
              )}
          </div>
          <div class='row gap sheet-actions'>
            <button
              class='button'
              onClick={() =>
                setFilter({ type, sort: 'rank', metas: [], year: undefined, tag: undefined })
              }
            >
              重置
            </button>
            <button
              class='button button-main grow'
              onClick={() => {
                onChange({ month: undefined, tag: undefined, year: undefined, ...filter })
                close()
              }}
            >
              查看结果
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
