/**
 * 构建 PWA: expo export → dist/, 再写入 Service Worker 的版本号与预缓存清单
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PWA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST_DIR = path.join(PWA_DIR, 'dist')

execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', 'dist'], {
  cwd: PWA_DIR,
  stdio: 'inherit',
  env: { NODE_OPTIONS: '--max-old-space-size=6144', ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' }
})

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(file) : [file]
  })
}
const toUrl = file => `/${path.relative(DIST_DIR, file).split(path.sep).join('/')}`

rmSync(path.join(DIST_DIR, 'metadata.json'), { force: true })
const files = walk(DIST_DIR)
const html = readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8')
if (!/<script[^>]+src="\/_expo\//.test(html)) throw new Error('index.html 未引用入口脚本')
const unsafe = files.map(toUrl).filter(url => /[^\w./-]/.test(url))
if (unsafe.length) throw new Error(`文件路径含有需要 URL 编码的字符:\n${unsafe.join('\n')}`)

// 全部脚本预缓存, 图片与字体在首次使用时缓存
const precache = [
  '/',
  '/manifest.webmanifest',
  '/icons/splash.png',
  '/icons/splash-night.png',
  ...files.filter(file => /_expo\/static\/.+\.(js|css)$/.test(file)).map(toUrl)
].sort()

const hash = createHash('sha256')
files
  .filter(file => !file.endsWith('sw.js'))
  .sort()
  .forEach(file => hash.update(toUrl(file)).update(readFileSync(file)))
const version = hash.digest('hex').slice(0, 12)

const swFile = path.join(DIST_DIR, 'sw.js')
writeFileSync(
  swFile,
  `self.__PRECACHE__ = ${JSON.stringify(precache)}\n` +
    readFileSync(swFile, 'utf8').replace('__VERSION__', version)
)

const total = files.reduce((sum, file) => sum + statSync(file).size, 0)
console.log(
  `PWA 构建完成: 版本 ${version}, ${files.length} 个文件, ${(total / 1048576).toFixed(1)} MB, 预缓存 ${precache.length} 项`
)
