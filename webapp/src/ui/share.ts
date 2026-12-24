/** 分享链接, 不支持系统分享时复制 */
import { showMenu, toast, toastError } from './overlay'

export const copy = (text: string) =>
  navigator.clipboard.writeText(text).then(() => toast('已复制'), toastError)

export async function share(title: string, url: string) {
  if (!navigator.share) return copy(url)
  try {
    await navigator.share({ title, url })
  } catch (error) {
    // 用户取消分享
    if ((error as Error).name !== 'AbortError') copy(url)
  }
}

/** 保存文件, 手机上通过系统分享存入「文件」 */
export async function saveFile(content: string, name: string, type: string) {
  const file = new File([content], name, { type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      const { name: reason } = error as Error
      if (reason === 'AbortError') return
      if (reason === 'NotAllowedError') {
        // 准备文件用时过长, 需要重新点按才能打开分享
        showMenu(
          [{ label: '保存文件', icon: 'save', onSelect: () => saveFile(content, name, type) }],
          '文件已准备好'
        )
        return
      }
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60 * 1000)
}
