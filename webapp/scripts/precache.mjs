/** 把构建产物清单与版本写入 Service Worker */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath, entry.name).slice(dist.length + 1))
  .filter(name => name !== 'sw.js' && name !== '_headers')
  .sort()

const hash = createHash('sha256')
files.forEach(name => hash.update(name).update(readFileSync(join(dist, name))))
const version = hash.digest('hex').slice(0, 12)

const path = join(dist, 'sw.js')
const urls = ['./', ...files.filter(name => name !== 'index.html')]
writeFileSync(
  path,
  readFileSync(path, 'utf8')
    .replace('__VERSION__', version)
    .replace('const PRECACHE = []', `const PRECACHE = ${JSON.stringify(urls)}`)
)
console.log(`version ${version}, ${files.length} files`)
