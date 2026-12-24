/** 排行榜与条目浏览 */
import { useState } from 'preact/hooks'
import { browseSubjects, type BrowseQuery } from '../lib/api'
import { SUBJECT_TYPES, typeLabel } from '../lib/format'
import { useInfinite } from '../lib/query'
import type { SlimSubject, SubjectType } from '../lib/types'
import { Header } from '../ui/common'
import { Icon } from '../ui/icon'
import { SubjectItem } from '../ui/items'
import { showMenu } from '../ui/overlay'
import { InfiniteList } from './subject-lists'

const PAGE_SIZE = 24

const SORTS: { value: BrowseQuery['sort']; label: string }[] = [
  { value: 'rank', label: '排名' },
  { value: 'trends', label: '热度' },
  { value: 'collects', label: '收藏数' },
  { value: 'date', label: '日期' },
  { value: 'title', label: '名称' }
]

interface Props {
  type?: SubjectType
  sort?: BrowseQuery['sort']
  year?: number
  month?: number
  tag?: string
  title?: string
}

export function Rank({ title, tag, ...initial }: Props) {
  const [type, setType] = useState<SubjectType>(initial.type || 2)
  const [sort, setSort] = useState(initial.sort || 'rank')
  const [year, setYear] = useState(initial.year)
  const [month, setMonth] = useState(initial.month)
  const key = ['rank', type, sort, year, month, tag].join('|')

  const query = useInfinite<SlimSubject>(
    key,
    offset =>
      browseSubjects({
        type,
        sort,
        year,
        month: year ? month : undefined,
        page: Math.floor(offset / PAGE_SIZE) + 1,
        ...(tag && { tags: [tag], tagsCat: 'subject' as const })
      }),
    { ttl: 60 * 60 * 1000 }
  )

  const chooseYear = () => {
    const current = new Date().getFullYear() + 1
    showMenu(
      [
        { label: '不限年份', isActive: !year, onSelect: () => setYear(undefined) },
        ...Array.from({ length: current - 1959 }, (_, index) => current - index).map(value => ({
          label: `${value} 年`,
          isActive: value === year,
          onSelect: () => setYear(value)
        }))
      ],
      '年份'
    )
  }
  const chooseMonth = () =>
    showMenu(
      [
        { label: '不限月份', isActive: !month, onSelect: () => setMonth(undefined) },
        ...Array.from({ length: 12 }, (_, index) => index + 1).map(value => ({
          label: `${value} 月`,
          isActive: value === month,
          onSelect: () => setMonth(value)
        }))
      ],
      '月份'
    )

  return (
    <div class='screen'>
      <Header title={<span>{tag ? `标签: ${tag}` : title || '排行榜'}</span>} />
      <div class='pills'>
        <button
          class='pill'
          onClick={() =>
            showMenu(
              SUBJECT_TYPES.map(item => ({
                label: item.label,
                isActive: item.type === type,
                onSelect: () => setType(item.type)
              })),
              '类型'
            )
          }
        >
          {typeLabel(type)} <Icon name='down' size={16} />
        </button>
        <button
          class='pill'
          onClick={() =>
            showMenu(
              SORTS.map(item => ({
                label: item.label,
                isActive: item.value === sort,
                onSelect: () => setSort(item.value)
              })),
              '排序'
            )
          }
        >
          {SORTS.find(item => item.value === sort)!.label} <Icon name='down' size={16} />
        </button>
        <button class='pill' data-active={!!year} onClick={chooseYear}>
          {year ? `${year} 年` : '年份'} <Icon name='down' size={16} />
        </button>
        {year && (
          <button class='pill' data-active={!!month} onClick={chooseMonth}>
            {month ? `${month} 月` : '月份'} <Icon name='down' size={16} />
          </button>
        )}
      </div>
      <InfiniteList key={key} query={query}>
        {(subject: SlimSubject) => <SubjectItem key={subject.id} subject={subject} />}
      </InfiniteList>
    </div>
  )
}
