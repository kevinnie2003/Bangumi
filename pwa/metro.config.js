/**
 * PWA 构建使用的 Metro 配置
 *
 * 解析规则 (仅对上游源码 src/ 与 pwa/ 自身生效):
 *  1. npm 包命中 shims/ 时改用替身
 *  2. 上游源码按 iOS 平台取文件 (.ios.tsx > .native.tsx > .tsx), 不使用 Storybook 的 .web 文件
 *  3. overrides/ 内存在同路径文件时覆盖上游文件
 *  4. 其余 npm 包按 web 平台解析
 */
const fs = require('fs')
const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')
const { FileStore } = require('metro-cache')

const PWA_DIR = __dirname
const ROOT_DIR = path.resolve(__dirname, '..')
const SRC_DIR = path.join(ROOT_DIR, 'src')
const MODULES_DIR = path.join(ROOT_DIR, 'modules')
const OVERRIDES_DIR = path.join(PWA_DIR, 'overrides')
const SHIMS_DIR = path.join(PWA_DIR, 'shims')
const RNW_COMPILER_DIR = path.join(
  PWA_DIR,
  'node_modules/react-native-web/dist/exports/StyleSheet/compiler'
)
if (!fs.existsSync(path.join(RNW_COMPILER_DIR, 'createReactDOMStyle.js'))) {
  throw new Error(
    'react-native-web 目录结构已变化, 需要调整 runtime/create-react-dom-style.js 的接入方式'
  )
}

/** npm 包内部文件的替换: 引用方目录、引用路径、替换文件 */
const internals = [
  {
    dir: path.join(ROOT_DIR, 'node_modules/@react-navigation/bottom-tabs/lib/module/views'),
    request: './ScreenFallback',
    file: path.join(PWA_DIR, 'runtime/tab-screen.js')
  },
  {
    dir: path.join(ROOT_DIR, 'node_modules/react-native-gesture-handler/lib/module/web/tools'),
    request: '../utils',
    file: path.join(PWA_DIR, 'runtime/gesture-utils.js')
  },
  {
    dir: path.join(PWA_DIR, 'node_modules/react-native-web/dist/exports'),
    request: '../../modules/useElementLayout',
    probe: '../modules/useElementLayout/index.js',
    file: path.join(PWA_DIR, 'runtime/use-element-layout.js')
  }
]
internals.forEach(({ dir, request, probe = `${request}.js` }) => {
  if (!fs.existsSync(path.join(dir, probe))) {
    throw new Error(
      `${path.relative(ROOT_DIR, dir)} 目录结构已变化, 需要调整 ${request} 的替换方式`
    )
  }
})

/** 别名、mobx facade、cheerio 映射等都沿用上游配置, 上游调整时自动跟随 */
const upstream = require('../metro.config.js')

const EXTS = ['.tsx', '.ts', '.jsx', '.js']

/** 收集目录下的模块: { 去扩展名的相对路径 → 绝对路径 } */
function collect(dir, base = dir, result = {}) {
  if (!fs.existsSync(dir)) return result
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      collect(file, base, result)
    } else if (EXTS.includes(path.extname(entry.name))) {
      result[path.relative(base, file).replace(/\.[^.]+$/, '')] = file
    }
  }
  return result
}

/** npm 包名 → 替身文件, 如 shims/@sdcx/nested-scroll.tsx */
const shims = collect(SHIMS_DIR)

/** 上游相对路径 → 覆盖文件, 如 overrides/src/constants/device/index.ts */
const overrides = collect(OVERRIDES_DIR)

const isInside = (file, dir) => file.startsWith(dir + path.sep)

/** 去掉扩展名与平台后缀, 得到用于匹配覆盖文件的键 */
const toOverrideKey = file =>
  path.relative(ROOT_DIR, file).replace(/(\.(ios|native|web|android))?\.[^.]+$/, '')

/** 覆盖文件里用 `@upstream/xxx` 引用被覆盖的原文件 */
const UPSTREAM_PREFIX = '@upstream/'

function resolveRequest(context, moduleName, platform) {
  const resolve = (name, targetPlatform) =>
    upstream.resolver.resolveRequest(context, name, targetPlatform)

  if (platform !== 'web') return resolve(moduleName, platform)

  if (moduleName.startsWith(UPSTREAM_PREFIX)) {
    return resolve(path.join(SRC_DIR, moduleName.slice(UPSTREAM_PREFIX.length)), 'ios')
  }

  const origin = context.originModulePath

  // react-native-web 的样式转换换成对齐 Yoga 语义的版本
  if (moduleName === './createReactDOMStyle' && isInside(origin, RNW_COMPILER_DIR)) {
    return { type: 'sourceFile', filePath: path.join(PWA_DIR, 'runtime/create-react-dom-style.js') }
  }
  const internal = internals.find(
    ({ dir, request }) => request === moduleName && isInside(origin, dir)
  )
  if (internal) return { type: 'sourceFile', filePath: internal.file }

  const isApp =
    isInside(origin, SRC_DIR) ||
    isInside(origin, MODULES_DIR) ||
    (isInside(origin, PWA_DIR) && !origin.includes(`${path.sep}node_modules${path.sep}`))
  if (!isApp) return resolve(moduleName, platform)

  // @pwa/react-native 由 babel.config.js 改写而来
  const packageName = moduleName === '@pwa/react-native' ? 'react-native' : moduleName
  if (shims[packageName] && !isInside(origin, SHIMS_DIR)) {
    return { type: 'sourceFile', filePath: shims[packageName] }
  }

  let resolved
  try {
    resolved = resolve(moduleName, 'ios')
  } catch (error) {
    return resolve(moduleName, platform)
  }
  if (!resolved.filePath || resolved.filePath.includes(`${path.sep}node_modules${path.sep}`)) {
    return resolve(moduleName, platform)
  }

  const override = overrides[toOverrideKey(resolved.filePath)]
  if (override) return { type: 'sourceFile', filePath: override }
  return resolved
}

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(PWA_DIR)

config.cacheStores = [new FileStore({ root: path.join(PWA_DIR, 'node_modules/.cache/metro') })]
config.watchFolders = [SRC_DIR, MODULES_DIR, path.join(ROOT_DIR, 'node_modules')]
config.resolver.nodeModulesPaths = [
  path.join(PWA_DIR, 'node_modules'),
  path.join(ROOT_DIR, 'node_modules')
]
config.resolver.extraNodeModules = upstream.resolver.extraNodeModules
config.resolver.assetExts = Array.from(
  new Set([...config.resolver.assetExts, ...upstream.resolver.assetExts])
)
config.resolver.blockList = [/\/pwa\/(dist|\.wrangler)\/.*/]
config.resolver.resolveRequest = resolveRequest
config.transformer.assetPlugins = [
  ...(config.transformer.assetPlugins || []),
  require.resolve('./scripts/asset-path-plugin.js')
]
config.transformer.getTransformOptions = upstream.transformer.getTransformOptions
// 与 Hermes 一致保留函数名, 上游用组件名作为 React key
config.transformer.minifierConfig = {
  ...config.transformer.minifierConfig,
  keep_classnames: true,
  keep_fnames: true
}

module.exports = config
