/**
 * iOS 样式的系统对话框 (Alert / Alert.prompt), 直接操作 DOM, 不依赖 React 树
 */
const STYLE = `
.bgm-alert-mask{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.32);opacity:0;transition:opacity .2s;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;-webkit-user-select:none;user-select:none}
.bgm-alert-mask.show{opacity:1}
.bgm-alert{width:270px;max-height:80%;display:flex;flex-direction:column;border-radius:14px;overflow:hidden;background:rgba(250,250,250,.9);color:#000;-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%);transform:scale(1.12);transition:transform .2s}
.bgm-alert-mask.show .bgm-alert{transform:none}
.bgm-alert-body{padding:19px 16px;text-align:center;overflow:auto;-webkit-overflow-scrolling:touch}
.bgm-alert-title{font-size:17px;font-weight:600;line-height:22px}
.bgm-alert-message{margin-top:4px;font-size:13px;line-height:18px;white-space:pre-wrap;word-break:break-word}
.bgm-alert input{width:100%;box-sizing:border-box;margin-top:14px;padding:6px 8px;border:.5px solid rgba(60,60,67,.3);border-radius:7px;font-size:16px;background:#fff;color:#000;outline:none}
.bgm-alert-actions{display:flex;border-top:.5px solid rgba(60,60,67,.3)}
.bgm-alert-actions.column{flex-direction:column}
.bgm-alert button{flex:1;min-width:0;min-height:44px;padding:10px 8px;border:0;background:none;color:#007aff;font:inherit;font-size:17px;line-height:22px;cursor:pointer}
.bgm-alert button:active{background:rgba(120,120,128,.2)}
.bgm-alert button.cancel{font-weight:600}
.bgm-alert button.destructive{color:#ff3b30}
.bgm-alert-actions:not(.column) button+button{border-left:.5px solid rgba(60,60,67,.3)}
.bgm-alert-actions.column button+button{border-top:.5px solid rgba(60,60,67,.3)}
.bgm-alert-mask.dark .bgm-alert{background:rgba(37,37,37,.88);color:#fff}
.bgm-alert-mask.dark button{color:#0a84ff}
.bgm-alert-mask.dark button.destructive{color:#ff453a}
.bgm-alert-mask.dark .bgm-alert-actions,.bgm-alert-mask.dark button+button{border-color:rgba(84,84,88,.65)!important}
.bgm-alert-mask.dark input{background:#1c1c1e;color:#fff;border-color:rgba(84,84,88,.65)}
`

let styleReady = false
let queue = Promise.resolve()

const element = (tag, className, text) => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function open({ title, message, buttons, input, dismissOnHide }) {
  if (!styleReady) {
    styleReady = true
    document.head.appendChild(element('style', '', STYLE))
  }

  return new Promise(resolve => {
    const mask = element('div', 'bgm-alert-mask')
    if (document.documentElement.dataset.theme === 'dark') mask.classList.add('dark')
    mask.setAttribute('role', 'alertdialog')
    mask.setAttribute('aria-modal', 'true')

    const dialog = element('div', 'bgm-alert')
    const body = element('div', 'bgm-alert-body')
    if (title) body.appendChild(element('div', 'bgm-alert-title', String(title)))
    if (message) body.appendChild(element('div', 'bgm-alert-message', String(message)))

    let field = null
    if (input) {
      field = element('input')
      field.type = input.secure ? 'password' : 'text'
      field.value = input.defaultValue || ''
      body.appendChild(field)
    }
    dialog.appendChild(body)

    const close = () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      mask.classList.remove('show')
      setTimeout(() => {
        mask.remove()
        resolve()
      }, 200)
    }
    const handleVisibility = () => document.hidden && close()
    if (dismissOnHide) document.addEventListener('visibilitychange', handleVisibility)

    const actions = element('div', 'bgm-alert-actions')
    if (buttons.length > 2) actions.classList.add('column')
    buttons.forEach(button => {
      const node = element('button', button.style || '', button.text || '好')
      node.type = 'button'
      node.addEventListener('click', () => {
        close()
        button.onPress?.(field ? field.value : undefined)
      })
      actions.appendChild(node)
    })
    dialog.appendChild(actions)
    mask.appendChild(dialog)
    document.body.appendChild(mask)
    requestAnimationFrame(() => mask.classList.add('show'))
    field?.focus()
  })
}

const normalize = buttons =>
  Array.isArray(buttons) && buttons.length ? buttons : [{ text: '好', style: 'cancel' }]

/** 多个对话框依次弹出 */
const enqueue = options => {
  queue = queue.then(() => open(options))
}

export const Alert = {
  alert(title, message, buttons, options) {
    enqueue({
      title,
      message,
      buttons: normalize(buttons),
      dismissOnHide: options?.dismissOnHide
    })
  },
  prompt(title, message, callbackOrButtons, type, defaultValue) {
    const buttons =
      typeof callbackOrButtons === 'function'
        ? [
            { text: '取消', style: 'cancel' },
            { text: '好', onPress: callbackOrButtons }
          ]
        : normalize(callbackOrButtons)
    enqueue({ title, message, buttons, input: { secure: type === 'secure-text', defaultValue } })
  }
}
