/** 同时运行各组测试, 每组使用独立的浏览器与服务器 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const SUITES = ['smoke', 'pages', 'features', 'community']

const run = name =>
  new Promise(resolve => {
    const child = spawn(process.execPath, [fileURLToPath(new URL(`${name}.mjs`, import.meta.url))])
    let output = ''
    child.stdout.on('data', data => (output += data))
    child.stderr.on('data', data => (output += data))
    child.on('close', code => {
      console.log(`[${name}]\n${output}`)
      resolve(code === 0)
    })
  })

const results = await Promise.all(SUITES.map(run))
process.exit(results.every(Boolean) ? 0 : 1)
