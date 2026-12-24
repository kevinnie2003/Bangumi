/** 语雀文档正文 (lake 格式) 转换为网页 */

const escapeHtml = value =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const isHttp = url => /^https?:\/\//i.test(url || '')

/** 图片、分割线、文档引用等以 card 标签存放, 内容在 value 中 */
function renderCard(name, value) {
  if (name === 'hr') return '<hr>'
  let data
  try {
    data = JSON.parse(decodeURIComponent(value.replace(/^data:/, '')))
  } catch {
    return ''
  }
  if (name === 'image' && isHttp(data.src)) {
    const width = Number(data.width) || 0
    return `<img src="${escapeHtml(data.src)}" loading="lazy"${
      width ? ` style="width:${width}px"` : ''
    }>`
  }
  const link = data.src || data.url
  if (!isHttp(link)) return data.code ? `<pre>${escapeHtml(data.code)}</pre>` : ''
  return `<a href="${escapeHtml(link)}">${escapeHtml(data.detail?.title || data.name || link)}</a>`
}

export const renderContent = content =>
  content
    .replace(/<!doctype[^>]*>|<meta[^>]*>/gi, '')
    .replace(/<card\b([^>]*)>(?:\s*<\/card>)?/gi, (_match, attributes) => {
      const name = attributes.match(/\bname="([^"]*)"/)?.[1]
      const value = attributes.match(/\bvalue="([^"]*)"/)?.[1] || ''
      return renderCard(name, value)
    })
    .replace(/<\/card>/gi, '')

const getStyle = isDark => `
:root{color-scheme:${isDark ? 'dark' : 'light'}}
body{margin:0;padding:16px 16px 48px;font:15px/1.7 -apple-system,"PingFang SC",sans-serif;color:${
  isDark ? 'rgba(255,255,255,.88)' : 'rgba(0,0,0,.85)'
};background:transparent;word-break:break-word;-webkit-text-size-adjust:100%}
h1{margin:0;font-size:22px;line-height:1.4}h2{margin:28px 0 8px;font-size:19px}h3{margin:20px 0 6px;font-size:16px}
p{margin:6px 0}ul,ol{margin:6px 0;padding-left:22px}
.time{margin:4px 0 20px;font-size:12px;color:#8e8e93}
a{color:#fe8a95}img{max-width:100%;height:auto;border-radius:8px;vertical-align:top}
hr{margin:20px 0;border:0;border-top:1px solid rgba(142,142,147,.3)}
code,pre{padding:2px 5px;font:13px/1.5 ui-monospace,Menlo,monospace;border-radius:4px;background:rgba(142,142,147,.18)}
pre{padding:10px;overflow-x:auto}
details{margin:8px 0;padding:6px 12px;border-radius:8px;background:rgba(142,142,147,.12)}summary{font-weight:600}
blockquote{margin:8px 0;padding:2px 12px;border-left:3px solid rgba(142,142,147,.4);color:#8e8e93}
table{display:block;overflow-x:auto;border-collapse:collapse}td{min-width:64px;padding:4px 8px;border:1px solid rgba(142,142,147,.3)}
span[style*="color"]{${isDark ? 'color:inherit!important;' : ''}}
`

export const buildDocument = ({ title, content, content_updated_at: time }, isDark) =>
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${getStyle(
    isDark
  )}</style></head><body><h1>${escapeHtml(title)}</h1><div class="time">更新于 ${escapeHtml(
    String(time || '').slice(0, 10)
  )}</div>${renderContent(content)}</body></html>`
