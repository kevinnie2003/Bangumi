/**
 * 覆盖 更新内容 / 特色功能 的云文档展示:
 * 语雀网页按地址栏路径识别文档, 经转发内嵌时无法显示正文, 改为取文档接口的正文自行排版
 */
import React, { useEffect, useMemo, useState } from 'react'
import { observer } from 'mobx-react'
import WebView from 'react-native-webview'
import { Loading, Text, Touchable } from '@components'
import { SafeAreaView } from '@_'
import { _ } from '@stores'
import { open } from '@utils'
import { HTML_SINGLE_DOC } from '@constants'
import { memoStyles } from '@upstream/screens/web-view/versions/component/web/styles'
import { buildDocument } from './utils'

/** 指南文档所在的知识库 */
const BOOK_ID = 20767469

const getDocUrl = key => `https://www.yuque.com/api/docs/${key}?book_id=${BOOK_ID}`

function Web({ uri }) {
  const styles = memoStyles()
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    setDoc(null)
    setError(false)
    fetch(getDocUrl(uri))
      .then(response => response.json())
      .then(({ data }) => {
        if (!data?.content) throw new Error('empty')
        if (active) setDoc(data)
      })
      .catch(() => active && setError(true))
    return () => {
      active = false
    }
  }, [uri, retry])

  const { isDark } = _
  const source = useMemo(
    () => doc && { html: buildDocument(doc, isDark), baseUrl: 'https://www.yuque.com/' },
    [doc, isDark]
  )

  return (
    <SafeAreaView style={styles.webview}>
      {source ? (
        <WebView
          style={styles.webview}
          source={source}
          onShouldStartLoadWithRequest={({ url }) => {
            open(url)
            return false
          }}
        />
      ) : error ? (
        <Touchable style={styles.loading} onPress={() => setRetry(retry + 1)}>
          <Text type='sub' size={13} align='center'>
            文档加载失败，点击重试
          </Text>
          <Text
            style={_.mt.md}
            type='main'
            size={13}
            align='center'
            onPress={() => open(HTML_SINGLE_DOC(uri))}
          >
            在浏览器中打开
          </Text>
        </Touchable>
      ) : (
        <Loading style={styles.loading} />
      )}
    </SafeAreaView>
  )
}

export default observer(Web)
