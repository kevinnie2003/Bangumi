/**
 * PWA 构建使用的 Babel 配置, 与上游 babel.config.js 相互独立
 */
const path = require('path')

const ROOT_DIR = path.resolve(__dirname, '..')

/** 使用 react-native 替身的源码目录 */
const APP_DIRS = [
  path.join(ROOT_DIR, 'src'),
  path.join(ROOT_DIR, 'modules'),
  path.join(__dirname, 'overrides')
]

/**
 * babel-preset-expo 在 web 平台会把 react-native 直接改写为 react-native-web,
 * 并把 Platform.OS / Platform.select 静态替换为 web 的值; 这里在预设之前改为 iOS
 */
function useIOSReactNative({ types: t }) {
  const MODULE_NAME = '@pwa/react-native'
  const isReactNative = node => t.isStringLiteral(node, { value: 'react-native' })

  return {
    name: 'pwa-use-ios-react-native',
    visitor: {
      Program: {
        enter(program, { filename = '' }) {
          if (!APP_DIRS.some(dir => filename.startsWith(dir + path.sep))) return

          program.traverse({
            'ImportDeclaration|ExportNamedDeclaration|ExportAllDeclaration'({ node }) {
              if (isReactNative(node.source)) node.source = t.stringLiteral(MODULE_NAME)
            },
            CallExpression({ node }) {
              const isLoad = t.isIdentifier(node.callee, { name: 'require' }) || t.isImport(node.callee)
              if (isLoad && isReactNative(node.arguments[0])) {
                node.arguments[0] = t.stringLiteral(MODULE_NAME)
              }
            },
            MemberExpression(path) {
              const { object, property } = path.node
              if (!t.isIdentifier(object, { name: 'Platform' })) return
              if (t.isIdentifier(property, { name: 'OS' })) {
                path.replaceWith(t.stringLiteral('ios'))
              } else if (t.isIdentifier(property, { name: 'select' })) {
                // 计算属性写法不会被预设识别, 由替身在运行时取 ios 分支
                path.node.property = t.stringLiteral('select')
                path.node.computed = true
              }
            }
          })
        }
      }
    }
  }
}

module.exports = function (api) {
  api.cache(true)
  return {
    presets: ['babel-preset-expo'],
    plugins: [useIOSReactNative]
  }
}
