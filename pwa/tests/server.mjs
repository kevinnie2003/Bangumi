/**
 * 本地测试服务器: 用 Node 直接运行 Worker, 静态资源取自 dist/
 *
 * node tests/server.mjs [port]
 * DIST_DIR=../webapp/dist node tests/server.mjs [port]
 */
import { createServer } from 'node:http'
import { registerHooks } from 'node:module'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const PWA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST_DIR = path.resolve(process.env.DIST_DIR || path.join(PWA_DIR, 'dist'))

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf'
}

/** Worker 源码按打包器习惯省略扩展名 */
registerHooks({
  resolve(specifier, context, next) {
    if (/^\.{1,2}\//.test(specifier) && !path.extname(specifier)) {
      return next(`${specifier}.js`, context)
    }
    return next(specifier, context)
  }
})

export async function loadWorker() {
  return (await import(pathToFileURL(path.join(PWA_DIR, 'worker/index.js')).href)).default
}

/** 模拟 Workers Static Assets (single-page-application), 含特殊字符的路径同样跳转到编码后的地址 */
export const ASSETS = {
  async fetch(request) {
    const { pathname } = new URL(request.url)
    if (/[^\w./-]/.test(pathname)) {
      const Location = pathname.split('/').map(i => encodeURIComponent(decodeURIComponent(i))).join('/')
      return new Response(null, { status: 307, headers: { Location } })
    }
    let file = path.join(DIST_DIR, path.normalize(decodeURIComponent(pathname)))
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html')
    if (!file.startsWith(DIST_DIR) || !existsSync(file)) file = path.join(DIST_DIR, 'index.html')
    return new Response(readFileSync(file), {
      headers: { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }
    })
  }
}

export async function startServer({ port = 0, env = {} } = {}) {
  const worker = await loadWorker()
  const server = createServer(async (req, res) => {
    try {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const hasBody = !['GET', 'HEAD'].includes(req.method)
      const request = new Request(`http://${req.headers.host}${req.url}`, {
        method: req.method,
        headers: Object.entries(req.headers).map(([name, value]) => [name, String(value)]),
        body: hasBody ? Buffer.concat(chunks) : undefined
      })
      const response = await worker.fetch(request, { ASSETS, ...env })
      res.writeHead(response.status, Object.fromEntries(response.headers))
      if (response.body) {
        for await (const chunk of response.body) res.write(chunk)
      }
      res.end()
    } catch (error) {
      console.error(req.url, error)
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  })
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve))
  return { server, url: `http://localhost:${server.address().port}` }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await startServer({ port: Number(process.argv[2]) || 8787 })
  console.log(`PWA 测试服务器: ${url}`)
}
