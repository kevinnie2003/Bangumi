/** BBCode 富文本 */
import type { ComponentChildren } from 'preact'
import { memo } from 'preact/compat'
import { useMemo, useState } from 'preact/hooks'
import { emojiUrl } from '../lib/emoji'
import { decode } from '../lib/format'
import { openUrl, push } from '../lib/router'
import { settings } from '../lib/settings'
import { RemoteImage } from './image'

interface Element {
  tag: string
  value: string
  children: Node[]
}

type Node = string | Element

const TAGS = new Set([
  'b',
  'i',
  'u',
  's',
  'color',
  'size',
  'url',
  'img',
  'photo',
  'quote',
  'code',
  'mask',
  'user',
  'subject',
  'left',
  'center',
  'right',
  'align',
  'list',
  'float',
  'font'
])

/** 内容按原文显示的标签 */
const RAW_TAGS = new Set(['code', 'img', 'photo'])

/** 未闭合的标签按普通文字处理 */
export function parse(source: string): Node[] {
  const root: Element = { tag: '', value: '', children: [] }
  const stack: (Element & { raw: string })[] = []
  const top = () => stack[stack.length - 1] || root
  const pattern = /\[(\/)?([a-z]+)(?:=([^\]]*))?\]/gi
  let last = 0
  let match: RegExpExecArray | null

  const text = (value: string) => value && top().children.push(value)
  const unwrap = () => {
    const { raw, children } = stack.pop()!
    top().children.push(raw, ...children)
  }

  while ((match = pattern.exec(source))) {
    const [raw, isClosing, name, value = ''] = match
    const tag = name.toLowerCase()
    if (!TAGS.has(tag)) continue

    if (!isClosing) {
      text(source.slice(last, match.index))
      last = pattern.lastIndex
      if (RAW_TAGS.has(tag)) {
        const end = source.toLowerCase().indexOf(`[/${tag}]`, last)
        if (end < 0) {
          text(raw)
          continue
        }
        top().children.push({ tag, value, children: [source.slice(last, end)] })
        last = pattern.lastIndex = end + tag.length + 3
        continue
      }
      stack.push({ tag, value, children: [], raw })
      continue
    }

    if (!stack.some(item => item.tag === tag)) continue
    text(source.slice(last, match.index))
    last = pattern.lastIndex
    while (top() !== root && (top() as Element).tag !== tag) unwrap()
    const { raw: _raw, ...element } = stack.pop()!
    top().children.push(element)
  }
  text(source.slice(last))
  while (stack.length) unwrap()
  return root.children
}

const plain = (nodes: Node[]): string =>
  nodes.map(node => (typeof node === 'string' ? node : plain(node.children))).join('')

/** 去掉标签后的文字, 用于摘要 */
export const toPlain = (source: string) =>
  decode(plain(parse(source)))
    .replace(/\((?:bgm|musume_|blake_)\d+\)/g, '')
    .trim()

const INLINE = /\(((?:bgm|musume_|blake_)\d+)\)|(https?:\/\/[^\s<>"'，。；：！？、）】》」』\])]+)/g

function Text({ children }: { children: string }) {
  const text = decode(children)
  const parts: ComponentChildren[] = []
  let last = 0
  for (const match of text.matchAll(INLINE)) {
    const [raw, emoji, url] = match
    const src = emoji && emojiUrl(emoji)
    if (!src && !url) continue
    parts.push(text.slice(last, match.index))
    last = match.index + raw.length
    if (src) {
      parts.push(
        <img
          class={emoji.startsWith('bgm') ? 'emoji' : 'emoji emoji-large'}
          loading='lazy'
          src={src}
          alt={raw}
        />
      )
    } else {
      parts.push(<Link url={url}>{shorten(url)}</Link>)
    }
  }
  parts.push(text.slice(last))
  return <>{parts}</>
}

const shorten = (url: string) => {
  const text = url.replace(/^https?:\/\//, '')
  return text.length > 42 ? `${text.slice(0, 40)}…` : text
}

const Link = ({
  url,
  title,
  children
}: {
  url: string
  title?: string
  children: ComponentChildren
}) => (
  <a
    href={url}
    onClick={event => {
      event.preventDefault()
      event.stopPropagation()
      openUrl(url, title)
    }}
  >
    {children}
  </a>
)

function Mask({ children }: { children: ComponentChildren }) {
  const [isShown, setIsShown] = useState(false)
  return (
    <span
      class='mask'
      data-shown={isShown}
      onClick={event => {
        event.stopPropagation()
        setIsShown(!isShown)
      }}
    >
      {children}
    </span>
  )
}

const COLOR = /^(#[\da-f]{3,8}|[a-z]+|rgba?\([\d\s,.%]+\))$/i

function renderElement({ tag, value, children }: Element): ComponentChildren {
  const content = () => render(children)
  switch (tag) {
    case 'b':
      return <b>{content()}</b>
    case 'i':
      return <i>{content()}</i>
    case 'u':
      return <u>{content()}</u>
    case 's':
      return <s>{content()}</s>
    case 'color':
      return <span style={COLOR.test(value) ? { color: value } : undefined}>{content()}</span>
    case 'size': {
      const size = Math.min(28, Math.max(10, parseInt(value) || 15))
      return <span style={{ fontSize: size, lineHeight: 1.5 }}>{content()}</span>
    }
    case 'url': {
      const text = plain(children)
      const url = decode(value || text)
        .trim()
        .replace(/^["']|["']$/g, '')
      if (!url) return content()
      return (
        <Link
          url={/^(https?:)?\/|^mailto:/.test(url) ? url : `https://${url}`}
          title={value ? text : undefined}
        >
          {value ? content() : shorten(url)}
        </Link>
      )
    }
    case 'img':
      return (
        <RemoteImage src={decode(plain(children)).trim()} isShown={settings.value.hasTopicImages} />
      )
    case 'photo': {
      const path = plain(children).trim()
      return (
        <RemoteImage
          src={/^https?:/.test(path) ? path : `https://lain.bgm.tv/pic/photo/l/${path}`}
          isShown={settings.value.hasTopicImages}
        />
      )
    }
    case 'quote':
      return <blockquote>{render(trimNodes(children))}</blockquote>
    case 'code':
      return <code>{decode(plain(children))}</code>
    case 'mask':
      return <Mask>{content()}</Mask>
    case 'user': {
      const name = plain(children)
      return (
        <a
          onClick={event => {
            event.stopPropagation()
            push('User', { username: value || name })
          }}
        >
          @{name}
        </a>
      )
    }
    case 'subject':
      return <Link url={`https://bgm.tv/subject/${value || plain(children)}`}>{content()}</Link>
    case 'center':
    case 'right':
      return <div style={{ textAlign: tag }}>{content()}</div>
    default:
      return content()
  }
}

const trimNodes = (nodes: Node[]) =>
  nodes.map((node, index) => {
    if (typeof node !== 'string') return node
    if (index === 0) node = node.trimStart()
    return index === nodes.length - 1 ? node.trimEnd() : node
  })

const BLOCKS = new Set(['quote', 'center', 'right'])

/** 引用等独占一行的内容前后不再额外换行 */
const render = (nodes: Node[]): ComponentChildren =>
  nodes.map((node, index) => {
    if (typeof node !== 'string') return renderElement(node)
    const isBlock = (item?: Node) => typeof item === 'object' && BLOCKS.has(item.tag)
    if (isBlock(nodes[index - 1])) node = node.replace(/^\s*\n/, '')
    if (isBlock(nodes[index + 1])) node = node.replace(/\n\s*$/, '')
    return <Text>{node}</Text>
  })

export const BBCode = memo(
  ({ children, class: className = '' }: { children: string; class?: string }) => {
    const nodes = useMemo(
      () => trimNodes(parse((children || '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n'))),
      [children]
    )
    return <div class={`bbcode ${className}`}>{render(nodes)}</div>
  }
)
