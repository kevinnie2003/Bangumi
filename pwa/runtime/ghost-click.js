/**
 * 拦截点击穿透: 遮罩、菜单在 pointerup 时关闭后, 浏览器随后派发的 click 会落到其下方的元素
 */
let pressed = null
let covered = []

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
    if (!event.detail || !pressed || !(target instanceof Node)) return
    if (pressed.contains(target) || target.contains(pressed)) return
    // 按下期间重新渲染出来的元素不在按下时的层叠列表里, 不拦截
    if (!covered.includes(target)) return
    event.preventDefault()
    event.stopImmediatePropagation()
  },
  true
)
