/**
 * 自动聚焦的输入框在手势内挂载时先弹出键盘, 上游的延迟聚焦随后接管
 */
import { useLayoutEffect } from 'react'
import { useInputRef as useUpstreamInputRef } from '@upstream/components/input/hooks'
import { holdKeyboard } from '../../../../runtime/keyboard'

export * from '@upstream/components/input/hooks'

export function useInputRef(options) {
  const { autoFocus } = options
  useLayoutEffect(() => {
    if (autoFocus) holdKeyboard()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return useUpstreamInputRef(options)
}
