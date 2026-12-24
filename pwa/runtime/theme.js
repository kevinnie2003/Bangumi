/**
 * 把 App 主题同步到网页: 状态栏颜色、页面底色、系统控件与对话框的明暗
 */
import { autorun } from 'mobx'
import { _ } from '@stores'

export function syncTheme() {
  autorun(() => {
    const { isDark, colorPlain } = _
    const root = document.documentElement
    root.dataset.theme = isDark ? 'dark' : 'light'
    root.style.colorScheme = isDark ? 'dark' : 'light'
    root.style.backgroundColor = colorPlain
    document.body.style.backgroundColor = colorPlain

    const [meta, ...rest] = document.querySelectorAll('meta[name="theme-color"]')
    rest.forEach(item => item.remove())
    meta.removeAttribute('media')
    meta.content = colorPlain
  })
}
