import { defineConfig } from 'vite'

/** 部署路径, 以 / 结尾 */
const base = process.env.BASE_PATH || '/next/'

export default defineConfig({
  base,
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    target: ['es2022', 'safari16.4'],
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 800
  },
  server: {
    // 开发时把转发请求交给本地 Worker (node ../pwa/tests/server.mjs 8787)
    proxy: { '^/_(proxy|image|auth)': 'http://localhost:8787' }
  }
})
