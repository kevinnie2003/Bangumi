/** 搜索 */
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { searchMonos, searchSubjects } from '../lib/api'
import { SUBJECT_TYPES } from '../lib/format'
import { useInfinite } from '../lib/query'
import { openUrl } from '../lib/router'
import { persisted } from '../lib/store'
import type { SlimMono, SlimSubject, SubjectType } from '../lib/types'
import { Header } from '../ui/common'
import { Icon } from '../ui/icon'
import { MonoItem, SubjectItem } from '../ui/items'
import { showMenu } from '../ui/overlay'
import { Scroll } from '../ui/scroll'
import { InfiniteList } from './subject-lists'

type Category = SubjectType | 0 | 'characters' | 'persons'

const CATEGORIES: { value: Category; label: string }[] = [
  { value: 0, label: '全部' },
  ...SUBJECT_TYPES.map(({ type, label }) => ({ value: type as Category, label })),
  { value: 'characters', label: '角色' },
  { value: 'persons', label: '人物' }
]

const SORTS = [
  { value: 'match', label: '匹配程度' },
  { value: 'heat', label: '收藏人数' },
  { value: 'rank', label: '排名' },
  { value: 'score', label: '评分' }
]

const history = persisted<{ list: string[] }>('search-history', { list: [] })
const lastCategory = persisted<Category>('search-category', 0)

export function Search({ keyword: initial = '' }: { keyword?: string }) {
  const [text, setText] = useState(initial)
  const [keyword, setKeyword] = useState(initial)
  const [sort, setSort] = useState('match')
  const input = useRef<HTMLInputElement>(null)
  const category = lastCategory.value

  // 由点按打开时可直接弹出键盘
  useLayoutEffect(() => {
    if (!initial) input.current!.focus({ preventScroll: true })
  }, [])

  const submit = (value: string) => {
    const next = value.trim()
    if (!next) return
    input.current!.blur()
    if (/^https?:\/\/(bgm\.tv|bangumi\.tv|chii\.in)\//.test(next)) {
      openUrl(next)
      return
    }
    setText(next)
    setKeyword(next)
    history.value = {
      list: [next, ...history.value.list.filter(item => item !== next)].slice(0, 20)
    }
  }

  return (
    <div class='screen'>
      <Header
        class='search-header'
        title={
          <form
            class='search-field'
            action='#'
            onSubmit={event => {
              event.preventDefault()
              submit(text)
            }}
          >
            <Icon name='search' size={18} />
            <input
              ref={input}
              type='search'
              enterkeyhint='search'
              autocapitalize='off'
              autocorrect='off'
              placeholder='条目、角色、人物'
              value={text}
              onInput={event => setText(event.currentTarget.value)}
            />
            {text && (
              <button
                type='button'
                aria-label='清除'
                onClick={() => {
                  setText('')
                  setKeyword('')
                  input.current!.focus()
                }}
              >
                <Icon name='clear' size={18} />
              </button>
            )}
          </form>
        }
        right={
          <button class='search-submit' onClick={() => submit(text)}>
            搜索
          </button>
        }
      />
      <div class='pills'>
        {CATEGORIES.map(({ value, label }) => (
          <button
            key={label}
            class='pill'
            data-active={value === category}
            onClick={() => (lastCategory.value = value)}
          >
            {label}
          </button>
        ))}
        {typeof category === 'number' && (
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
            <Icon name='sort' size={16} /> {SORTS.find(item => item.value === sort)!.label}
          </button>
        )}
      </div>
      {!keyword ? (
        <History onSelect={submit} />
      ) : typeof category === 'number' ? (
        <SubjectResults
          key={`${keyword}|${category}|${sort}`}
          keyword={keyword}
          type={category}
          sort={sort}
        />
      ) : (
        <MonoResults key={`${keyword}|${category}`} keyword={keyword} kind={category} />
      )}
    </div>
  )
}

function History({ onSelect }: { onSelect: (keyword: string) => void }) {
  const { list } = history.value
  return (
    <Scroll>
      {list.map(item => (
        <div key={item} class='row history' onClick={() => onSelect(item)}>
          <Icon name='clock' size={18} class='sub' />
          <span class='grow clamp-1'>{item}</span>
          <button
            class='icon-button'
            aria-label='删除记录'
            onClick={event => {
              event.stopPropagation()
              history.value = { list: list.filter(value => value !== item) }
            }}
          >
            <Icon name='close' size={16} class='sub' />
          </button>
        </div>
      ))}
    </Scroll>
  )
}

function SubjectResults({
  keyword,
  type,
  sort
}: {
  keyword: string
  type: SubjectType | 0
  sort: string
}) {
  const query = useInfinite<SlimSubject>(`search|${type}|${sort}|${keyword}`, offset =>
    searchSubjects(keyword, type, sort, offset)
  )
  return (
    <InfiniteList query={query} empty='没有找到相关条目'>
      {(subject: SlimSubject) => <SubjectItem key={subject.id} subject={subject} />}
    </InfiniteList>
  )
}

function MonoResults({ keyword, kind }: { keyword: string; kind: 'characters' | 'persons' }) {
  const query = useInfinite<SlimMono>(`search|${kind}|${keyword}`, offset =>
    searchMonos(kind, keyword, offset)
  )
  return (
    <InfiniteList query={query} empty='没有找到相关结果'>
      {(mono: SlimMono) => (
        <MonoItem key={mono.id} kind={kind === 'characters' ? 'character' : 'person'} mono={mono} />
      )}
    </InfiniteList>
  )
}
