/**
 * 时光机页面只在挂载时初始化一次, 且收藏列表按请求时的用户名保存
 *  - 登录或切换账号后, 按新用户重新初始化
 *  - 用户名在列表请求之后才取得时, 按用户名重新请求列表
 */
import { useEffect, useRef } from 'react'
import { userStore } from '@stores'
import { useUserPage as useUpstreamUserPage } from '@upstream/screens/user/v2/hooks'

export function useUserPage(props) {
  const context = useUpstreamUserPage(props)
  const { $ } = context

  // 调用方为 observer 组件, 以下取值变化会触发重新渲染
  const userId = userStore.isLogin && !$.params.userId ? userStore.myUserId : 0
  const username = userId ? String($.username) : ''
  const last = useRef({ userId, username })

  useEffect(() => {
    const prev = last.current
    last.current = { userId, username }
    if (!userId) return

    if (prev.userId !== userId) {
      $.init()
    } else if (prev.username !== username) {
      // 相同请求刚发出过时会被请求层拦截并抛错
      $.fetchUserCollections(true).catch(() => {})
    }
  }, [$, userId, username])

  return context
}
