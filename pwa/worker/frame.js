/**
 * 内嵌网页: 供 WebView 替身以 iframe 展示
 *
 * 响应强制 CSP sandbox 且不给 allow-same-origin, 页面运行在独立的不透明源里,
 * 读不到本应用的存储
 */
const SANDBOX = 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox'

const escapeAttribute = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/** 让页面内的 ReactNativeWebView.postMessage 与 injectJavaScript 可用 */
const BRIDGE = `<script>(function(){
window.ReactNativeWebView={postMessage:function(data){parent.postMessage({__bgmWebView:'message',data:String(data)},'*')},injectedObjectJson:function(){return null}};
addEventListener('message',function(event){if(event.source!==parent||!event.data||event.data.__bgmWebView!=='inject')return;(0,eval)(event.data.script)});
})()</script>`

export async function createFrameResponse(response, url) {
  const type = response.headers.get('content-type') || 'text/html; charset=utf-8'
  const headers = {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'Content-Security-Policy': SANDBOX,
    'X-Content-Type-Options': 'nosniff'
  }
  if (!/text\/html/i.test(type)) {
    return new Response(response.body, { status: response.status, headers })
  }

  const head = `<base href="${escapeAttribute(url.href)}">${BRIDGE}`
  const source = await response.text()
  const body = /<head[^>]*>/i.test(source)
    ? source.replace(/<head[^>]*>/i, match => `${match}${head}`)
    : `${head}${source}`
  return new Response(body, {
    status: response.status,
    headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' }
  })
}
