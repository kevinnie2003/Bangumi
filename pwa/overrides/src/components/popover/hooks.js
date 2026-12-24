/**
 * 会打开输入框的菜单项在菜单收起后才执行, 点按时先弹出键盘
 */
import { useMemo } from 'react'
import { usePopoverItems as useUpstreamPopoverItems } from '@upstream/components/popover/hooks'
import { holdKeyboard } from '../../../../runtime/keyboard'

export * from '@upstream/components/popover/hooks'

/** 回复 / 编辑, 含繁体 */
const INPUT_ACTIONS = /^(回[复復]|[编編][辑輯])/

/** 编辑回复需要先请求原文 */
const HOLD_TIMEOUT = 4000

export function usePopoverItems(options) {
  const result = useUpstreamPopoverItems(options)
  const { items: upstreamItems } = result

  const items = useMemo(
    () =>
      upstreamItems.map(item =>
        item.onPress && INPUT_ACTIONS.test(item.text)
          ? {
              ...item,
              onPress: event => {
                holdKeyboard(HOLD_TIMEOUT)
                item.onPress(event)
              }
            }
          : item
      ),
    [upstreamItems]
  )

  return { ...result, items }
}
