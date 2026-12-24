/**
 * 安装 PWA 依赖, react-dom 与 react-native-web 的版本跟随根目录的 react 与 Expo SDK
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PWA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const readJson = file => JSON.parse(readFileSync(file, 'utf8'))
const npm = (...args) =>
  execFileSync('npm', [...args, '--no-audit', '--no-fund'], { cwd: PWA_DIR, stdio: 'inherit' })

npm('install')

const root = name => path.join(PWA_DIR, '../node_modules', name)
const wanted = {
  'react-dom': readJson(root('react/package.json')).version,
  'react-native-web': readJson(root('expo/bundledNativeModules.json'))['react-native-web']
}
// 依赖范围写法与 package.json 相同时已由上一步装好
const { dependencies } = readJson(path.join(PWA_DIR, 'package.json'))
const changed = Object.entries(wanted).filter(([name, version]) => dependencies[name] !== version)
if (changed.length) {
  console.log('跟随上游调整版本:', Object.fromEntries(changed))
  npm('install', '--no-save', ...changed.map(([name, version]) => `${name}@${version}`))
}
