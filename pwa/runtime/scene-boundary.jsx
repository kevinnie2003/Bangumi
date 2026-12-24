/**
 * 页面容器边界
 *  - 页面代码按需下载, 未就绪时显示加载状态, 不阻塞转场、返回与其他页面
 *  - 单个页面渲染出错时只替换该页内容, 可返回或重试
 */
import { Component, Suspense } from 'react'

/** 分包下载失败 (网络中断, 或部署后旧分包已不存在); lazy 会缓存失败结果, 需要重新载入 */
const isLoadError = error =>
  error?.name === 'AsyncRequireError' ||
  /loading module|failed to load|importing a module/i.test(String(error?.message))

function Loading({ onBack }) {
  return (
    <div style={styles.container} className='pwa-scene-loading' aria-label='加载中'>
      {onBack && (
        <button style={styles.back} aria-label='返回' onClick={onBack}>
          <svg width='24' height='24' viewBox='0 0 24 24' fill='currentColor'>
            <path d='M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z' />
          </svg>
        </button>
      )}
      <div className='pwa-spinner' />
    </div>
  )
}

export class SceneBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  handleRetry = () => {
    if (isLoadError(this.state.error)) window.location.reload()
    else this.setState({ error: null })
  }

  render() {
    const { onBack, children } = this.props
    const { error } = this.state
    if (!error) return <Suspense fallback={<Loading onBack={onBack} />}>{children}</Suspense>

    const isLoad = isLoadError(error)
    return (
      <div style={styles.container} role='alert'>
        <div style={styles.title}>{isLoad ? '页面加载失败' : '页面出错了'}</div>
        <div style={styles.message}>
          {isLoad ? '请检查网络后重试' : String(error?.message || error).slice(0, 200)}
        </div>
        <div style={styles.actions}>
          {onBack && (
            <button style={styles.button} onClick={onBack}>
              返回
            </button>
          )}
          <button style={styles.button} onClick={this.handleRetry}>
            重试
          </button>
        </div>
      </div>
    )
  }
}

const styles = {
  container: {
    position: 'relative',
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    color: '#8e8e93',
    fontFamily: '-apple-system, sans-serif',
    textAlign: 'center'
  },
  back: {
    position: 'absolute',
    top: 20,
    left: 0,
    width: 48,
    height: 48,
    padding: 12,
    border: 0,
    color: 'inherit',
    background: 'none'
  },
  title: { fontSize: 16, fontWeight: 600 },
  message: { marginTop: 8, fontSize: 12, wordBreak: 'break-word' },
  actions: { display: 'flex', gap: 12, marginTop: 20 },
  button: {
    minWidth: 88,
    height: 40,
    border: 0,
    borderRadius: 20,
    fontSize: 14,
    color: 'inherit',
    backgroundColor: 'rgba(142, 142, 147, 0.2)'
  }
}
