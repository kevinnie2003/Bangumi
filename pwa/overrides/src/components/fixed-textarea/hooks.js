/**
 * iOS 网页只有在手势回调内聚焦才会弹出键盘, 上游延迟聚焦的入口改为同步聚焦
 */
import { flushSync } from 'react-dom'
import { useStableFn } from '@utils/hooks'
import { usePanelController as useUpstreamPanelController } from '@upstream/components/fixed-textarea/hooks'

export {
  useKeyboard,
  useReplyHistory,
  useStorageSync,
  useTextareaValue
} from '@upstream/components/fixed-textarea/hooks'

export function usePanelController(options) {
  const controller = useUpstreamPanelController(options)
  const { textAreaRef } = options

  /** 输入框会随键盘上移, 不需要浏览器滚动到可视区 */
  const focusInput = useStableFn(() => {
    textAreaRef.current?.focus?.({ preventScroll: true })
    controller.focusInput()
  })

  const handleFocus = useStableFn(() => {
    if (controller.showTextarea) {
      controller.handleFocus()
      return
    }

    // 输入框在展开后才可编辑
    flushSync(controller.handleFocus)
    focusInput()
  })

  const handleHideBgm = useStableFn(() => {
    controller.handleHideBgm()
    focusInput()
  })

  const handleHideReplyHistory = useStableFn(() => {
    controller.handleHideReplyHistory()
    focusInput()
  })

  return {
    ...controller,
    focusInput,
    handleFocus,
    handleHideBgm,
    handleHideReplyHistory
  }
}
