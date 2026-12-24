/**
 * 拦截点击穿透:
 *  - 遮罩、菜单在 pointerup 时关闭后, 浏览器随后派发的 click 会落到其下方的元素
 *  - 长按时弹出的面板出现在手指下方, 松手后派发的 click 会落到面板上
 */
let pressed = null
let covered = []

/** 元素所在的页面, 弹层在所有页面之外 */
const getScene = element => element.closest('[data-scene]')

window.addEventListener(
  'pointerdown',
  event => {
    pressed = event.target
    covered = document.elementsFromPoint(event.clientX, event.clientY)
  },
  true
)

window.addEventListener(
  'click',
  event => {
    const { target } = event
    // detail 为 0 的 click 由脚本或键盘触发
    if (!event.detail || !pressed || !(target instanceof Element)) return
    if (pressed.contains(target) || target.contains(pressed)) return
    // 按下期间在原位重新渲染出来的元素不在按下时的层叠列表里, 不拦截
    const overlaid = pressed.isConnected && getScene(pressed) !== getScene(target)
    if (!covered.includes(target) && !overlaid) return
    event.preventDefault()
    event.stopImmediatePropagation()
  },
  true
)
