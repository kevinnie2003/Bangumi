/** 底部输入面板 */
import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { EMOJI_GROUPS, emojiUrl } from '../lib/emoji'
import { readLocal, writeLocal } from '../lib/store'
import { me } from '../lib/session'
import { push } from '../lib/router'
import { Icon, type IconName } from './icon'
import { openOverlay, Sheet, toast, toastError } from './overlay'

interface ComposerOptions {
  title: ComponentChildren
  placeholder?: string
  /** 草稿的存储名称 */
  draftKey: string
  initial?: string
  maxLength?: number
  /** 需要填写标题时的提示文字 */
  heading?: string
  onSubmit: (content: string, heading: string) => Promise<unknown>
}

/** 未登录时转到登录页 */
export function requireLogin() {
  if (me.value) return true
  toast('请先登录')
  push('Login')
  return false
}

export function compose(options: ComposerOptions) {
  if (requireLogin()) openOverlay(close => <Composer {...options} onClose={close} />)
}

const WRAPS: { icon: IconName; label: string; tag: string }[] = [
  { icon: 'bold', label: '粗体', tag: 'b' },
  { icon: 'mask', label: '遮罩', tag: 'mask' },
  { icon: 'strike', label: '删除线', tag: 's' },
  { icon: 'image', label: '图片地址', tag: 'img' },
  { icon: 'link', label: '链接', tag: 'url' }
]

function Composer({
  title,
  placeholder,
  draftKey,
  initial = '',
  maxLength,
  heading,
  onSubmit,
  onClose
}: ComposerOptions & { onClose: () => void }) {
  const [value, setValue] = useState(() => readLocal<string>(`draft:${draftKey}`) || initial)
  const [name, setName] = useState(() => readLocal<string>(`draft-title:${draftKey}`) || '')
  const [isEmoji, setIsEmoji] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const isReady = !!value.trim() && (!heading || !!name.trim())

  useLayoutEffect(() => {
    if (heading && !name) {
      nameInput.current!.focus({ preventScroll: true })
      return
    }
    const element = input.current!
    element.focus({ preventScroll: true })
    element.setSelectionRange(element.value.length, element.value.length)
  }, [])

  const change = (next: string) => {
    setValue(next)
    writeLocal(`draft:${draftKey}`, next || null)
  }

  /** 在光标处插入, 选中的文字放在前后标记之间 */
  const insert = (before: string, after = '') => {
    const element = input.current!
    const { selectionStart: start, selectionEnd: end } = element
    const selected = element.value.slice(start, end)
    const next =
      element.value.slice(0, start) + before + selected + after + element.value.slice(end)
    element.value = next
    const cursor = start + before.length + selected.length
    element.setSelectionRange(cursor, cursor)
    change(next)
  }

  const send = async (close: () => void) => {
    const content = value.trim()
    if (!isReady || isSending) return
    setIsSending(true)
    try {
      await onSubmit(content, name.trim())
      writeLocal(`draft:${draftKey}`, null)
      writeLocal(`draft-title:${draftKey}`, null)
      close()
    } catch (error) {
      toastError(error)
      setIsSending(false)
    }
  }

  return (
    <Sheet title={title} class='composer' onClose={onClose}>
      {close => (
        <>
          {heading && (
            <input
              ref={nameInput}
              class='composer-heading'
              data-follow-keyboard
              value={name}
              maxLength={80}
              placeholder={heading}
              onInput={event => {
                setName(event.currentTarget.value)
                writeLocal(`draft-title:${draftKey}`, event.currentTarget.value || null)
              }}
              onFocus={() => setIsEmoji(false)}
            />
          )}
          <textarea
            ref={input}
            data-follow-keyboard
            value={value}
            rows={heading ? 7 : 4}
            maxLength={maxLength}
            placeholder={placeholder}
            onInput={event => change(event.currentTarget.value)}
            onFocus={() => setIsEmoji(false)}
          />
          <div class='composer-bar' onMouseDown={event => event.preventDefault()}>
            <button
              class='icon-button'
              aria-label={isEmoji ? '键盘' : '表情'}
              onClick={() => {
                if (isEmoji) input.current!.focus({ preventScroll: true })
                else input.current!.blur()
                setIsEmoji(!isEmoji)
              }}
            >
              <Icon name={isEmoji ? 'keyboard' : 'emoji'} size={22} />
            </button>
            {WRAPS.map(({ icon, label, tag }) => (
              <button
                key={tag}
                class='icon-button'
                aria-label={label}
                onClick={() => insert(`[${tag}]`, `[/${tag}]`)}
              >
                <Icon name={icon} size={22} />
              </button>
            ))}
            <span class='grow' />
            {maxLength && (
              <span class='sub small'>
                {value.length}/{maxLength}
              </span>
            )}
            <button
              class='button button-main'
              disabled={!isReady || isSending}
              onClick={() => send(close)}
            >
              {isSending ? '发送中' : '发送'}
            </button>
          </div>
          {isEmoji && <EmojiPanel onSelect={code => insert(`(${code})`)} />}
        </>
      )}
    </Sheet>
  )
}

function EmojiPanel({ onSelect }: { onSelect: (code: string) => void }) {
  const [index, setIndex] = useState(0)
  return (
    <div class='emoji-panel' onMouseDown={event => event.preventDefault()}>
      <div class='pills'>
        {EMOJI_GROUPS.map(({ label }, item) => (
          <button
            key={label}
            class='pill'
            data-active={item === index}
            onClick={() => setIndex(item)}
          >
            {label}
          </button>
        ))}
      </div>
      <div key={index} class='emoji-grid'>
        {EMOJI_GROUPS[index].codes.map(code => (
          <button key={code} aria-label={code} onClick={() => onSelect(code)}>
            <img loading='lazy' src={emojiUrl(code)} alt='' />
          </button>
        ))}
      </div>
    </div>
  )
}
