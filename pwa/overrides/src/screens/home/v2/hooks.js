/**
 * 首页只在下拉时请求在玩的游戏, 开启游戏标签页后每次启动先请求一次
 */
import { useEffect } from 'react'
import { systemStore } from '@stores'
import { useHomePage as useUpstreamHomePage } from '@upstream/screens/home/v2/hooks'

export function useHomePage(props) {
  const context = useUpstreamHomePage(props)
  const { $ } = context

  // 调用方为 observer 组件, 以下取值变化会触发重新渲染
  const username =
    $.isLogin && systemStore.setting.showGame ? String($.usersInfo.username || $.userId) : ''

  useEffect(() => {
    if (username) $.fetchDoingGames(true).catch(() => {})
  }, [$, username])

  return context
}
