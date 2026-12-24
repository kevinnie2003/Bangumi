/**
 * 内置浏览器改为系统浏览器的新窗口
 */
import { openWebURL } from '../runtime/open-url'

export const openBrowserAsync = async url => {
  await openWebURL(url)
  return { type: 'opened' }
}

export const getCustomTabsSupportingBrowsersAsync = async () => ({
  browserPackages: [],
  servicePackages: []
})
