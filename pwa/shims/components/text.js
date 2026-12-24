/**
 * Text: 在 react-native-web 的基础上补齐 onTextLayout (按行给出文字与坐标),
 * 并对齐 Yoga 的测量方式: 横向排列时文字最宽不超过父级
 */
import { useCallback, useEffect, useRef } from 'react'
import { StyleSheet, Text as RNWText } from 'react-native-web'

/** 逐字读取渲染位置, 按行归并 */
export function measureLines(element) {
  const origin = element.getBoundingClientRect()
  const range = document.createRange()
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const lines = []
  let line = null

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const { data } = node
    for (let i = 0; i < data.length; ) {
      const char = String.fromCodePoint(data.codePointAt(i))
      range.setStart(node, i)
      range.setEnd(node, i + char.length)
      i += char.length

      const rects = range.getClientRects()
      const rect = rects[rects.length - 1]
      if (!rect || !rect.height) {
        if (line) line.text += char
        continue
      }
      if (!line || rect.top >= line.bottom - 1 || rect.bottom <= line.top + 1) {
        line = { text: '', left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
        lines.push(line)
      }
      line.text += char
      line.left = Math.min(line.left, rect.left)
      line.right = Math.max(line.right, rect.right)
      line.top = Math.min(line.top, rect.top)
      line.bottom = Math.max(line.bottom, rect.bottom)
    }
  }

  return lines.map(({ text, left, right, top, bottom }) => {
    const height = bottom - top
    return {
      text,
      x: left - origin.left,
      y: top - origin.top,
      width: right - left,
      height,
      ascender: height * 0.8,
      descender: height * 0.2,
      capHeight: height * 0.7,
      xHeight: height * 0.5
    }
  })
}

function MeasuredText({ ref, onTextLayout, ...props }) {
  const elementRef = useRef(null)
  const callback = useRef(onTextLayout)
  callback.current = onTextLayout

  const setRef = useCallback(
    element => {
      elementRef.current = element
      if (typeof ref === 'function') return ref(element)
      if (ref) ref.current = element
    },
    [ref]
  )

  useEffect(() => {
    const element = elementRef.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      if (!element.isConnected || !element.offsetWidth) return
      callback.current?.({ nativeEvent: { lines: measureLines(element) } })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [props.children])

  return <RNWText {...props} ref={setRef} style={[styles.text, props.style]} />
}

export default function Text(props) {
  if (props.onTextLayout) return <MeasuredText {...props} />
  return <RNWText {...props} style={[styles.text, props.style]} />
}

const styles = StyleSheet.create({
  text: { maxWidth: '100%' }
})
