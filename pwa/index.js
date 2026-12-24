/**
 * PWA 入口: 先装好浏览器侧的运行时垫片, 再加载上游 App
 */
import './runtime/polyfills'
import './runtime/network'
import './runtime/viewport'
import './runtime/ghost-click'
import './runtime/keyboard-press'
import { AppRegistry } from 'react-native-web'
import App from '../src/App'
import { registerServiceWorker } from './runtime/service-worker'
import { syncTheme } from './runtime/theme'

AppRegistry.registerComponent('main', () => App)
AppRegistry.runApplication('main', { rootTag: document.getElementById('root') })

syncTheme()
registerServiceWorker()
