/** 页面出错时只影响当前页面 */
import { Component, type ComponentChildren } from 'preact'
import { pop } from '../lib/router'

interface Props {
  canGoBack: boolean
  children: ComponentChildren
}

export class ErrorBoundary extends Component<Props, { error?: Error }> {
  state: { error?: Error } = {}

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error(error)
  }

  render({ canGoBack, children }: Props, { error }: { error?: Error }) {
    if (!error) return children
    return (
      <div class='state state-page'>
        <strong>页面出错了</strong>
        <p>{error.message}</p>
        <div class='row gap'>
          {canGoBack && (
            <button class='button' onClick={pop}>
              返回
            </button>
          )}
          <button class='button' onClick={() => this.setState({ error: undefined })}>
            重试
          </button>
        </div>
      </div>
    )
  }
}
