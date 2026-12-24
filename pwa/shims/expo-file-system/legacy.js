/**
 * expo-file-system/legacy 替身: 上游只用它中转要分享的文件, 内容暂存在内存中
 */
export const documentDirectory = 'memory://document/'
export const cacheDirectory = 'memory://cache/'
export const EncodingType = { UTF8: 'utf8', Base64: 'base64' }
export const FileSystemSessionType = { BACKGROUND: 0, FOREGROUND: 1 }

const files = new Map()

const MIME = {
  json: 'application/json',
  txt: 'text/plain',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp'
}

const toBytes = base64 => Uint8Array.from(atob(base64), char => char.charCodeAt(0))

/** 取出文件, 供 Share 替身调用系统分享面板 */
export function getMemoryFile(uri) {
  const file = files.get(uri)
  if (!file) return null
  const name = decodeURIComponent(uri.split('/').pop())
  return new File([file.data], name, {
    type: MIME[name.split('.').pop().toLowerCase()] || 'application/octet-stream'
  })
}

export async function writeAsStringAsync(uri, contents, { encoding } = {}) {
  files.set(uri, { data: encoding === EncodingType.Base64 ? toBytes(contents) : contents })
}

/** 打包资源 (如 .bin 数据) 通过网络读取 */
async function fetchFile(uri) {
  const response = await fetch(uri)
  if (!response.ok) throw new Error(`文件读取失败: ${uri} ${response.status}`)
  return { data: new Uint8Array(await response.arrayBuffer()) }
}

export async function readAsStringAsync(uri, { encoding } = {}) {
  const file = files.get(uri) || (/^(https?:|\/)/.test(uri) ? await fetchFile(uri) : null)
  if (!file) throw new Error(`文件不存在: ${uri}`)
  const { data } = file
  if (typeof data === 'string') return encoding === EncodingType.Base64 ? btoa(data) : data
  if (encoding !== EncodingType.Base64) return new TextDecoder().decode(data)
  const chunks = []
  for (let i = 0; i < data.length; i += 0x8000) {
    chunks.push(String.fromCharCode(...data.subarray(i, i + 0x8000)))
  }
  return btoa(chunks.join(''))
}

export async function deleteAsync(uri) {
  Array.from(files.keys()).forEach(key => {
    if (key === uri || key.startsWith(`${uri.replace(/\/$/, '')}/`)) files.delete(key)
  })
}

export async function getInfoAsync(uri) {
  const file = files.get(uri)
  return file
    ? { exists: true, isDirectory: false, uri, size: file.data.length, modificationTime: 0 }
    : { exists: false, isDirectory: false, uri }
}

export async function makeDirectoryAsync() {}

export async function moveAsync({ from, to }) {
  const file = files.get(from)
  if (!file) throw new Error(`文件不存在: ${from}`)
  files.set(to, file)
  files.delete(from)
}

export async function readDirectoryAsync(uri) {
  return Array.from(files.keys())
    .filter(key => key.startsWith(uri))
    .map(key => key.slice(uri.length))
}

export async function downloadAsync(url, uri) {
  const response = await fetch(url)
  files.set(uri, { data: new Uint8Array(await response.arrayBuffer()) })
  return { uri, status: response.status, headers: {}, mimeType: null }
}
