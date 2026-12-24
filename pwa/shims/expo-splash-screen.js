/**
 * expo-splash-screen 替身: 启动屏是 index.html 里的静态节点
 */
let hidden = false

export const preventAutoHideAsync = async () => true
export const setOptions = () => {}

export async function hideAsync() {
  if (hidden) return
  hidden = true
  const node = document.getElementById('splash')
  if (!node) return
  // 等首屏内容绘制后再淡出
  requestAnimationFrame(() => {
    node.style.opacity = '0'
    setTimeout(() => node.remove(), 320)
  })
}

export const hide = () => {
  hideAsync()
}
