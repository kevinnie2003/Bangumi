/**
 * 分享 / 保存文件
 *  - 系统分享面板要求由点击触发, 而截图通常在异步流程里生成, 所以先弹出预览层, 由用户点按钮
 *  - 图片预览可直接长按存入相册
 *
 * @param {File} file
 * @param {{ title?: string, tip?: string, link?: { label: string, url: string } | null }} options
 *   link 为优先展示的链接按钮
 */
export function shareFile(file, { title, tip: tipText, link: primary } = {}) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file)
    const isImage = file.type.startsWith('image/')

    const mask = document.createElement('div')
    mask.style.cssText =
      'position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;' +
      'padding:calc(env(safe-area-inset-top) + 16px) 16px calc(env(safe-area-inset-bottom) + 16px);background:rgba(0,0,0,.82);' +
      'font:15px/1.5 -apple-system,"PingFang SC",sans-serif;color:#fff'

    if (isImage) {
      const image = document.createElement('img')
      image.src = url
      image.style.cssText =
        'max-width:100%;min-height:0;flex-shrink:1;object-fit:contain;border-radius:8px;-webkit-touch-callout:default;user-select:auto;-webkit-user-select:auto'
      mask.appendChild(image)
      const tip = document.createElement('div')
      tip.textContent = '长按图片可存入相册'
      mask.appendChild(tip)
    } else {
      const name = document.createElement('div')
      name.textContent = title || file.name
      mask.appendChild(name)
      if (primary && tipText) {
        const tip = document.createElement('div')
        tip.textContent = tipText
        tip.style.cssText = 'font-size:13px;opacity:.6;text-align:center'
        mask.appendChild(tip)
      }
    }

    const close = shared => {
      mask.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      resolve(shared)
    }

    const actions = document.createElement('div')
    actions.style.cssText = 'display:flex;gap:12px;flex-shrink:0'
    const addButton = (label, background, onClick) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = label
      button.style.cssText = `min-width:112px;padding:11px 20px;border:0;border-radius:22px;background:${background};color:#fff;font:inherit`
      button.addEventListener('click', onClick)
      actions.appendChild(button)
    }
    addButton('关闭', 'rgba(255,255,255,.2)', () => close(false))
    if (primary) {
      addButton(primary.label, '#fe8a95', () => {
        window.open(primary.url, '_blank')
        close(true)
      })
    }
    addButton(
      isImage ? '分享 / 保存' : '保存文件',
      primary ? 'rgba(255,255,255,.2)' : '#fe8a95',
      async () => {
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file] })
            close(true)
          } catch (error) {
            if (error?.name !== 'AbortError') download()
          }
          return
        }
        download()
      }
    )
    const download = () => {
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
      close(true)
    }

    mask.appendChild(actions)
    document.body.appendChild(mask)
  })
}
