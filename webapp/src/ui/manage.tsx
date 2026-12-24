/** 收藏管理面板 */
import { useRef, useState } from 'preact/hooks'
import { completeEpisodes, deleteInterest, updateInterest } from '../lib/collect'
import { COLLECTION_TYPES, SCORE_LABELS, statusLabel } from '../lib/format'
import { settings } from '../lib/settings'
import type { CollectionType, Interest, SubjectType } from '../lib/types'
import { requireLogin } from './composer'
import { Segments, Switch } from './common'
import { Icon } from './icon'
import { confirm, openOverlay, Sheet, toast, toastError } from './overlay'

export interface ManageTarget {
  id: number
  type: SubjectType
  title: string
  /** 常用标签 */
  tags?: string[]
  interest?: Interest | null
}

export function manage(target: ManageTarget) {
  if (requireLogin()) openOverlay(close => <Manage {...target} onClose={close} />)
}

function Manage({
  id,
  type,
  title,
  tags: suggestions = [],
  interest,
  onClose
}: ManageTarget & { onClose: () => void }) {
  const [status, setStatus] = useState<CollectionType>(interest?.type || 1)
  const [rate, setRate] = useState(interest?.rate || 0)
  const [comment, setComment] = useState(interest?.comment || '')
  const [tags, setTags] = useState(interest?.tags.join(' ') || '')
  const [isPrivate, setIsPrivate] = useState(interest?.private || false)
  const [isSaving, setIsSaving] = useState(false)
  const selected = tags.split(/\s+/).filter(Boolean)

  const run = async (action: () => Promise<unknown>, message: string, close: () => void) => {
    setIsSaving(true)
    try {
      await action()
      toast(message)
      close()
    } catch (error) {
      toastError(error)
      setIsSaving(false)
    }
  }

  const toggleTag = (tag: string) =>
    setTags(
      (selected.includes(tag) ? selected.filter(item => item !== tag) : [...selected, tag]).join(
        ' '
      )
    )

  return (
    <Sheet title={title} onClose={onClose}>
      {close => (
        <div class='sheet-body manage'>
          <Rating value={rate} onChange={setRate} />
          <Segments
            options={COLLECTION_TYPES.map(value => ({ value, label: statusLabel(value, type) }))}
            value={status}
            onChange={setStatus}
          />
          <input
            class='field'
            data-follow-keyboard
            autocapitalize='off'
            placeholder='标签, 用空格分开'
            value={tags}
            onInput={event => setTags(event.currentTarget.value)}
          />
          {suggestions.length > 0 && (
            <div class='hscroll manage-tags'>
              {suggestions.map(tag => (
                <button
                  key={tag}
                  class='pill'
                  data-active={selected.includes(tag)}
                  onClick={() => toggleTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
          <textarea
            class='field'
            data-follow-keyboard
            rows={3}
            maxLength={380}
            placeholder='吐槽点什么'
            value={comment}
            onInput={event => setComment(event.currentTarget.value)}
          />
          <div class='row gap'>
            <Switch isOn={isPrivate} onChange={setIsPrivate} label='仅自己可见' />
            <span class='grow sub'>仅自己可见</span>
            {interest && (
              <button
                class='button'
                disabled={isSaving}
                onClick={async () => {
                  if (await confirm('删除这条收藏? 评分和吐槽也会一并删除', '删除收藏')) {
                    run(() => deleteInterest(id), '已删除收藏', close)
                  }
                }}
              >
                删除
              </button>
            )}
            <button
              class='button button-main'
              disabled={isSaving}
              onClick={() =>
                run(
                  async () => {
                    await updateInterest(id, {
                      type: status,
                      rate,
                      comment,
                      tags: selected,
                      private: isPrivate
                    })
                    const isEpisodic = type === 2 || type === 6
                    if (settings.value.isAutoComplete && status === 2 && isEpisodic) {
                      await completeEpisodes(id)
                    }
                  },
                  '已保存',
                  close
                )
              }
            >
              {isSaving ? '保存中' : '保存'}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  )
}

/** 点按或左右滑动评分 */
function Rating({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const row = useRef<HTMLDivElement>(null)
  const start = useRef(0)

  const valueAt = (clientX: number) => {
    const { left, width } = row.current!.getBoundingClientRect()
    return Math.min(10, Math.max(0, Math.ceil(((clientX - left) / width) * 10)))
  }

  return (
    <div class='rating'>
      <div class='rating-label'>{value ? `${value} · ${SCORE_LABELS[value]}` : '未评分'}</div>
      <div
        ref={row}
        class='rating-stars'
        role='slider'
        aria-label='评分'
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={value}
        onPointerDown={event => {
          start.current = value
          event.currentTarget.setPointerCapture(event.pointerId)
          onChange(valueAt(event.clientX))
        }}
        onPointerMove={event => event.buttons && onChange(valueAt(event.clientX))}
        onClick={event => {
          // 再次点按同一分数时取消评分
          if (valueAt(event.clientX) === start.current) onChange(0)
        }}
      >
        {[1, 2, 3, 4, 5].map(index => (
          <Icon
            key={index}
            size={36}
            name={
              value >= index * 2 ? 'star' : value === index * 2 - 1 ? 'star-half' : 'star-outline'
            }
          />
        ))}
      </div>
    </div>
  )
}
