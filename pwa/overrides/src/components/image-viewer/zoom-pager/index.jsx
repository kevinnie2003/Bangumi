/**
 * 覆盖大图查看器: 恢复系统的图片长按菜单 (存储到照片 / 拷贝), 其余页面由 index.html 统一关闭
 */
import React from 'react'
import ZoomPager from '@upstream/components/image-viewer/zoom-pager'

export default function ImageZoomPager(props) {
  return (
    <div style={styles.container}>
      <ZoomPager {...props} />
    </div>
  )
}

const styles = {
  container: { display: 'contents', WebkitTouchCallout: 'default' }
}
