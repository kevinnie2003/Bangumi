/**
 * react-native-webview 替身: 以沙箱 iframe 展示
 *  - source.html 用 srcdoc, 不授予 allow-same-origin, 页面读不到本应用的存储
 *  - source.uri 经 Worker 的 /_frame/ 转发, 以便去掉 X-Frame-Options 并注入通信脚本
 */
import { useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { StyleSheet, View } from 'react-native-web'
import { FRAME_PREFIX } from '../runtime/protocol'
import { toProxyUrl } from '../runtime/network'

const SANDBOX = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox'

const escapeAttribute = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/** 与 worker/frame.js 中的脚本保持一致, 额外把链接跳转交给 onShouldStartLoadWithRequest */
const BRIDGE = `<script>(function(){
window.ReactNativeWebView={postMessage:function(data){parent.postMessage({__bgmWebView:'message',data:String(data)},'*')},injectedObjectJson:function(){return null}};
addEventListener('message',function(event){if(event.source!==parent||!event.data||event.data.__bgmWebView!=='inject')return;(0,eval)(event.data.script)});
document.addEventListener('click',function(event){
var link=event.target.closest&&event.target.closest('a[href]');
if(!link||event.defaultPrevented)return;
var raw=link.getAttribute('href');
if(!raw||raw.charAt(0)==='#'||/^javascript:/i.test(raw))return;
event.preventDefault();
parent.postMessage({__bgmWebView:'navigate',url:link.href},'*');
});
})()</script>`

function buildDocument(html, baseUrl, beforeLoad) {
  const head =
    (baseUrl ? `<base href="${escapeAttribute(baseUrl)}">` : '') +
    BRIDGE +
    (beforeLoad ? `<script>${beforeLoad.replace(/<\/script/gi, '<\\/script')}</script>` : '')
  const document = String(html || '')
  return /<head[^>]*>/i.test(document)
    ? document.replace(/<head[^>]*>/i, match => match + head)
    : head + document
}

export function WebView({
  ref,
  style,
  containerStyle,
  source,
  injectedJavaScript,
  injectedJavaScriptBeforeContentLoaded,
  scrollEnabled = true,
  startInLoadingState,
  renderLoading,
  onMessage,
  onLoad,
  onLoadStart,
  onLoadEnd,
  onError,
  onShouldStartLoadWithRequest
}) {
  const frameRef = useRef(null)
  const { html, uri, baseUrl } = source || {}

  const handlers = useRef({})
  handlers.current = {
    injectedJavaScript,
    onMessage,
    onLoad,
    onLoadEnd,
    onShouldStartLoadWithRequest
  }

  const inject = script =>
    frameRef.current?.contentWindow?.postMessage({ __bgmWebView: 'inject', script }, '*')

  useImperativeHandle(ref, () => ({
    injectJavaScript: inject,
    postMessage: data => frameRef.current?.contentWindow?.postMessage(data, '*'),
    reload: () => {
      const frame = frameRef.current
      if (!frame) return
      // 沙箱内的页面无法直接调用 location.reload
      if (html !== undefined) frame.srcdoc = frame.srcdoc
      else frame.src = frame.src
    },
    goBack() {},
    goForward() {},
    stopLoading() {},
    requestFocus: () => frameRef.current?.focus(),
    clearCache() {},
    clearHistory() {}
  }))

  useEffect(() => {
    onLoadStart?.({ nativeEvent: { url: uri || baseUrl || '' } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html, uri])

  useEffect(() => {
    const handleMessage = event => {
      if (event.source !== frameRef.current?.contentWindow) return
      const { __bgmWebView: type, data, url } = event.data || {}
      if (type === 'message') {
        handlers.current.onMessage?.({ nativeEvent: { data, url: uri || baseUrl || '' } })
      } else if (type === 'navigate' && /^(https?|mailto|tel):/i.test(url)) {
        const allowed =
          handlers.current.onShouldStartLoadWithRequest?.({
            url,
            navigationType: 'click',
            isTopFrame: true
          }) ?? true
        if (allowed) window.open(url, '_blank', 'noopener')
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [baseUrl, uri])

  const frameProps = useMemo(() => {
    if (html !== undefined) {
      return { srcDoc: buildDocument(html, baseUrl, injectedJavaScriptBeforeContentLoaded) }
    }
    return { src: toProxyUrl(uri, FRAME_PREFIX) || uri }
  }, [baseUrl, html, injectedJavaScriptBeforeContentLoaded, uri])

  const handleLoad = () => {
    if (handlers.current.injectedJavaScript) inject(handlers.current.injectedJavaScript)
    const event = { nativeEvent: { url: uri || baseUrl || '', loading: false, title: '' } }
    handlers.current.onLoad?.(event)
    handlers.current.onLoadEnd?.(event)
  }

  return (
    <View style={[styles.container, containerStyle]}>
      <View style={[styles.body, style]}>
        <iframe
          {...frameProps}
          ref={frameRef}
          title='WebView'
          sandbox={SANDBOX}
          referrerPolicy='no-referrer'
          scrolling={scrollEnabled ? 'auto' : 'no'}
          allow='autoplay; fullscreen'
          style={{ flex: 1, width: '100%', height: '100%', border: 0, background: 'transparent' }}
          onLoad={handleLoad}
          onError={onError}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
  body: { flex: 1 }
})

export default WebView
