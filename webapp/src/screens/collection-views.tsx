/** 照片墙、词云与本地备份 */
import { useMemo, useState } from 'preact/hooks'
import { fetchAllCollections, fetchSubjectComments } from '../lib/api'
import { createBackup, restoreBackup, toCsv } from '../lib/backup'
import { fetchEverything } from '../lib/discover'
import { COLLECTION_TYPES, formatDate, statusLabel, SUBJECT_TYPES, titleOf } from '../lib/format'
import { useQuery } from '../lib/query'
import { popToRoot, push } from '../lib/router'
import { me } from '../lib/session'
import type { Collected, CollectionType, SubjectType } from '../lib/types'
import { toPlain } from '../ui/bbcode'
import { Empty, Header, List, Segments, Status } from '../ui/common'
import { requireLogin } from '../ui/composer'
import { Icon } from '../ui/icon'
import { Cover } from '../ui/image'
import { showMenu, toast, toastError } from '../ui/overlay'
import { Scroll } from '../ui/scroll'
import { saveFile } from '../ui/share'
import { Group, Link } from './setting-items'

const WALL_COLUMNS = 6

const useCollections = (type: SubjectType, status: CollectionType) =>
  useQuery(
    `all-collections|${me.value!.username}|${type}|${status}`,
    () => fetchAllCollections(me.value!.username, type, status),
    { ttl: 10 * 60 * 1000 }
  )

export function Wall() {
  const [type, setType] = useState<SubjectType>(2)
  const [status, setStatus] = useState<CollectionType>(2)
  const query = useCollections(type, status)
  const width = Math.floor(window.innerWidth / WALL_COLUMNS)

  return (
    <div class='screen'>
      <Header
        title='照片墙'
        right={query.data && <span class='sub small wall-count'>{query.data.length} 部</span>}
      />
      <div class='pills'>
        <button
          class='pill'
          data-active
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
          {SUBJECT_TYPES.find(item => item.type === type)!.label} <Icon name='down' size={16} />
        </button>
        {COLLECTION_TYPES.map(value => (
          <button
            key={value}
            class='pill'
            data-active={value === status}
            onClick={() => setStatus(value)}
          >
            {statusLabel(value, type)}
          </button>
        ))}
      </div>
      <Scroll onRefresh={query.refresh}>
        {query.data?.length === 0 && <Empty />}
        <div class='wall'>
          {query.data && (
            <List key={`${type}|${status}`} items={query.data} initial={60} step={60}>
              {({ subject }: Collected) => (
                <button
                  key={subject.id}
                  aria-label={titleOf(subject)}
                  onClick={() =>
                    push('Subject', {
                      id: subject.id,
                      title: titleOf(subject),
                      cover: subject.cover
                    })
                  }
                >
                  <Cover src={subject.cover} width={width} ratio={1.4} />
                </button>
              )}
            </List>
          )}
        </div>
        <Status {...query} />
      </Scroll>
    </div>
  )
}

// ---------------------------------------------------------------- 词云

const WORD_LIMIT = 90
const COMMENT_PAGES = 5
const COMMENT_PAGE_SIZE = 100

/** 没有含义的常见词 */
const STOP_WORDS = new Set(
  '自己 这个 那个 一个 没有 什么 还是 就是 但是 因为 所以 如果 可以 觉得 感觉 真的 不是 已经 有点 时候 这样 那么 非常 虽然 只是 不过 而且 后面 最后 一些 有些 怎么 这么 这部 作品 出来 起来 还有 以及 其实 比较 一样 不会 可能 应该 完全 他们 我们 的话 之后 然后 甚至 或者'.split(
    ' '
  )
)

function countWords(texts: string[]) {
  const counts = new Map<string, number>()
  const segmenter = new Intl.Segmenter('zh', { granularity: 'word' })
  texts.forEach(text => {
    const seen = new Set<string>()
    for (const { segment, isWordLike } of segmenter.segment(text)) {
      const word = segment.toLowerCase()
      if (!isWordLike || word.length < 2 || /^\d+$/.test(word) || STOP_WORDS.has(word)) continue
      seen.add(word)
    }
    seen.forEach(word => counts.set(word, (counts.get(word) || 0) + 1))
  })
  return counts
}

async function fetchCommentTexts(id: number) {
  const pages = await Promise.all(
    Array.from({ length: COMMENT_PAGES }, (_, index) =>
      fetchSubjectComments(id, index * COMMENT_PAGE_SIZE, undefined, COMMENT_PAGE_SIZE)
    )
  )
  return pages.flatMap(({ data }) => data.map(({ comment }) => toPlain(comment)))
}

type WordsProps = { source: 'mine' } | { source: 'subject'; id: number; title: string }

export const Words = (props: WordsProps) => (
  <div class='screen'>
    <Header title={<span>词云{props.source === 'subject' && ` · ${props.title}`}</span>} />
    {props.source === 'subject' ? <CommentWords id={props.id} /> : <MyWords />}
  </div>
)

function CommentWords({ id }: { id: number }) {
  const query = useQuery(`words|${id}`, async () => [...countWords(await fetchCommentTexts(id))], {
    ttl: 24 * 60 * 60 * 1000
  })
  return (
    <Scroll onRefresh={query.refresh}>
      <p class='sub small state-note'>统计最近的 {COMMENT_PAGES * COMMENT_PAGE_SIZE} 条吐槽</p>
      {query.data && <Cloud words={query.data} />}
      <Status {...query} />
    </Scroll>
  )
}

function MyWords() {
  const [source, setSource] = useState<'tags' | 'comments'>('tags')
  const [type, setType] = useState<SubjectType>(2)
  const query = useCollections(type, 2)
  const words = useMemo(() => {
    if (!query.data) return []
    if (source === 'comments') {
      return [...countWords(query.data.map(({ comment }) => comment).filter(Boolean))]
    }
    const counts = new Map<string, number>()
    query.data.forEach(({ tags, subject }) =>
      (tags.length ? tags : subject.tags.slice(0, 6)).forEach(tag =>
        counts.set(tag, (counts.get(tag) || 0) + 1)
      )
    )
    return [...counts]
  }, [query.data, source])

  return (
    <Scroll onRefresh={query.refresh}>
      <div class='words-options'>
        <Segments
          options={SUBJECT_TYPES.map(item => ({ value: item.type, label: item.label }))}
          value={type}
          onChange={setType}
        />
        <Segments
          options={[
            { value: 'tags', label: '收藏的标签' },
            { value: 'comments', label: '写过的吐槽' }
          ]}
          value={source}
          onChange={setSource}
        />
      </div>
      {query.data && <Cloud words={words} />}
      <Status {...query} />
    </Scroll>
  )
}

function Cloud({ words }: { words: [word: string, count: number][] }) {
  const shown = useMemo(() => {
    const top = [...words].sort((a, b) => b[1] - a[1]).slice(0, WORD_LIMIT)
    const max = Math.sqrt(top[0]?.[1] || 1)
    // 常见的词放在中间
    const arranged: { word: string; count: number; size: number; tone: number }[] = []
    top.forEach(([word, count], index) => {
      const item = {
        word,
        count,
        size: 12 + 30 * (Math.sqrt(count) / max) ** 1.6,
        tone: (index >> 1) % 4
      }
      if (index % 2) arranged.push(item)
      else arranged.unshift(item)
    })
    return arranged
  }, [words])
  if (!shown.length) return <Empty />
  return (
    <div class='cloud'>
      {shown.map(({ word, count, size, tone }) => (
        <button
          key={word}
          data-tone={tone}
          style={{ fontSize: size }}
          onClick={() => toast(`${word}: ${count} 次`)}
        >
          {word}
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- 备份

export function Backup() {
  const [progress, setProgress] = useState('')
  const date = formatDate(Date.now() / 1000).replace(/\D+/g, '-')

  const exportCollections = async (format: 'json' | 'csv') => {
    if (!requireLogin() || progress) return
    try {
      const items = await fetchEverything(setProgress)
      const content = format === 'json' ? JSON.stringify(items, null, 2) : toCsv(items)
      const type = format === 'json' ? 'application/json' : 'text/csv'
      await saveFile(content, `bangumi-${me.value!.username}-${date}.${format}`, type)
    } catch (error) {
      toastError(error)
    } finally {
      setProgress('')
    }
  }

  const importSettings = async (file?: File) => {
    if (!file) return
    try {
      restoreBackup(await file.text())
      toast('已恢复, 正在重新打开')
      setTimeout(() => {
        popToRoot()
        window.location.reload()
      }, 800)
    } catch (error) {
      toastError(error)
    }
  }

  return (
    <div class='screen'>
      <Header title='本地备份' />
      <Scroll>
        <Group
          title='收藏'
          note={progress || '包含全部收藏、评分、标签、吐槽与进度, 可用于存档或在表格中查看'}
        >
          <Link label='导出为表格 (CSV)' onSelect={() => exportCollections('csv')} />
          <Link label='导出为 JSON' onSelect={() => exportCollections('json')} />
        </Group>
        <Group
          title='App 数据'
          note='包含设置、屏蔽、备注、置顶、帖子收藏与浏览历史。不含登录信息和百度翻译密钥'
        >
          <Link
            label='导出'
            onSelect={() =>
              saveFile(createBackup(), `bangumi-app-${date}.json`, 'application/json').catch(
                toastError
              )
            }
          />
          <label class='row gap setting'>
            <span class='grow'>从文件恢复</span>
            <input
              type='file'
              accept='application/json,.json'
              hidden
              onChange={event => importSettings(event.currentTarget.files?.[0])}
            />
            <Icon name='right' size={20} class='sub' />
          </label>
        </Group>
      </Scroll>
    </div>
  )
}
