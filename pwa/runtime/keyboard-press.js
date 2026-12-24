/**
 * 外接键盘按回车 / 空格触发点击时, react-native-web 传出的是原生键盘事件, 补上 nativeEvent 与按钮中心坐标
 */
window.addEventListener(
  'keyup',
  event => {
    if ((event.key !== 'Enter' && event.key !== ' ') || !(event.target instanceof Element)) return
    const { left, top, width, height } = event.target.getBoundingClientRect()
    event.nativeEvent = { type: event.type, pageX: left + width / 2, pageY: top + height / 2 }
  },
  true
)
