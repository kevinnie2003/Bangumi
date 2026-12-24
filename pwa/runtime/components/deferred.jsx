/**
 * 先绘制空容器再渲染内容: 转场动画与标签切换立即响应, 不等待整页渲染完成
 */
import { useEffect, useState } from 'react'

export function Deferred({ children }) {
  const [isReady, setIsReady] = useState(false)

  useEffect(() => {
    let timer = 0
    const frame = requestAnimationFrame(() => {
      // 本帧绘制之后
      timer = setTimeout(() => setIsReady(true), 0)
    })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [])

  return isReady ? children : null
}
