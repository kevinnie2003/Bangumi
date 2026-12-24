/**
 * Metro 资源插件: 导出时把资源路径中需要 URL 编码的字符 (如 `@`) 换成下划线
 * Cloudflare 会把这类路径跳转到编码后的地址, 字体等资源会加载失败
 */
const EXPORT_PATH = '?export_path='
const sanitize = value => value.replace(/[^\w./-]/g, '_')

module.exports = asset => {
  const index = asset.httpServerLocation.indexOf(EXPORT_PATH)
  if (index === -1) return asset

  const start = index + EXPORT_PATH.length
  return {
    ...asset,
    name: sanitize(asset.name),
    httpServerLocation:
      asset.httpServerLocation.slice(0, start) + sanitize(asset.httpServerLocation.slice(start))
  }
}
