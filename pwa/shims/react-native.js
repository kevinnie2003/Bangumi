/**
 * react-native 替身 (仅上游源码使用): 以 react-native-web 为底, 平台身份为 iOS,
 * 并补齐 react-native-web 没有实现的系统能力
 */
import * as RNW from 'react-native-web'
import { getAssetByID } from 'react-native-web/dist/modules/AssetRegistry'
import { addKeyboardListener, isKeyboardVisible } from '../runtime/keyboard'
import { Alert } from '../runtime/dialog'
import { shareFile } from '../runtime/share-file'
import { getMemoryFile } from './expo-file-system/legacy'
import { getImageSize, resolveSource } from './expo-image'
import ScrollViewComponent from './components/scroll-view'
import TextComponent from './components/text'
import TextInputComponent from './components/text-input'
import {
  FlatList as FlatListComponent,
  SectionList as SectionListComponent
} from './components/lists'

export * from 'react-native-web'

const { AppState: RNWAppState, Linking: RNWLinking, StyleSheet: RNWStyleSheet } = RNW

const isIPad =
  /iPad/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** iOS 版本号 */
const version = navigator.userAgent.match(/OS (\d+)[_.](\d+)/)

export const Platform = {
  OS: 'ios',
  Version: version ? `${version[1]}.${version[2]}` : '17.0',
  isPad: isIPad,
  isTV: false,
  isVision: false,
  isTesting: false,
  constants: {},
  select: options =>
    'ios' in options ? options.ios : 'native' in options ? options.native : options.default
}

export { Alert }

export const Text = TextComponent

export const TextInput = TextInputComponent

export const Image = Object.assign(props => <RNW.Image {...props} />, {
  getSize: (uri, success, failure) => getImageSize({ uri }, success, failure),
  getSizeWithHeaders: (uri, headers, success, failure) =>
    getImageSize({ uri, headers }, success, failure),
  prefetch: uri => RNW.Image.prefetch(uri),
  queryCache: uris => RNW.Image.queryCache(uris),
  resolveAssetSource(source) {
    const { width, height } = (typeof source === 'number' && getAssetByID(source)) || source || {}
    return { uri: resolveSource(source), width, height, scale: 1 }
  }
})

export const ScrollView = ScrollViewComponent

/** 只作为参数载体, 下拉刷新由 ScrollView 读取其 props 后实现 */
export const RefreshControl = () => null

export const FlatList = FlatListComponent
export const SectionList = SectionListComponent

export const Animated = {
  ...RNW.Animated,
  ScrollView: RNW.Animated.createAnimatedComponent(ScrollViewComponent),
  FlatList: RNW.Animated.createAnimatedComponent(FlatListComponent),
  SectionList: RNW.Animated.createAnimatedComponent(SectionListComponent)
}

/** 原生 View 的 overflow: 'scroll' 等同裁切, 不会产生滚动容器 */
const toClipped = style => (style?.overflow === 'scroll' ? { ...style, overflow: 'hidden' } : style)

export const StyleSheet = Object.assign(Object.create(RNWStyleSheet), RNWStyleSheet, {
  hairlineWidth: 1 / (window.devicePixelRatio || 1),
  create: styles =>
    RNWStyleSheet.create(
      Object.fromEntries(Object.entries(styles).map(([key, style]) => [key, toClipped(style)]))
    )
})

/** 上游只读取可选的原生模块, 未提供时走各自的降级分支 */
export const NativeModules = {}

export const requireNativeComponent = () => RNW.View

export const TurboModuleRegistry = {
  get: () => null,
  getEnforcing: name => {
    throw new Error(`TurboModule ${name} 在 Web 上不可用`)
  }
}

export const Keyboard = {
  isVisible: isKeyboardVisible,
  addListener: addKeyboardListener,
  dismiss: () => {
    const active = document.activeElement
    if (active && active !== document.body) active.blur()
  },
  removeAllListeners() {},
  removeListener() {},
  scheduleLayoutAnimation() {},
  metrics: () => undefined
}

export const Clipboard = {
  /** 读取剪贴板需要用户手势, 被拒绝时返回空字符串 */
  async getString() {
    try {
      return (await navigator.clipboard?.readText()) || ''
    } catch {
      return ''
    }
  },
  setString(text) {
    const value = String(text)
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).catch(() => RNW.Clipboard.setString(value))
      return
    }
    RNW.Clipboard.setString(value)
  }
}

export const Share = {
  sharedAction: 'sharedAction',
  dismissedAction: 'dismissedAction',
  async share({ title, message, url }) {
    const file = url && getMemoryFile(url)
    if (file) {
      return { action: (await shareFile(file)) ? Share.sharedAction : Share.dismissedAction }
    }
    if (!navigator.share) {
      Clipboard.setString([message, url].filter(Boolean).join('\n'))
      return { action: Share.sharedAction }
    }
    try {
      await navigator.share({ title, text: message, url })
      return { action: Share.sharedAction }
    } catch {
      return { action: Share.dismissedAction }
    }
  }
}

export const ActionSheetIOS = {
  showActionSheetWithOptions(
    { title, message, options, cancelButtonIndex, destructiveButtonIndex },
    callback
  ) {
    const destructive = [].concat(destructiveButtonIndex ?? [])
    Alert.alert(
      title,
      message,
      options.map((text, index) => ({
        text,
        style:
          index === cancelButtonIndex
            ? 'cancel'
            : destructive.includes(index)
            ? 'destructive'
            : 'default',
        onPress: () => callback(index)
      }))
    )
  },
  showShareActionSheetWithOptions({ message, url }, failure, success) {
    Share.share({ message, url }).then(
      ({ action }) => success?.(action === Share.sharedAction, action),
      failure
    )
  },
  dismissActionSheet() {}
}

export const Linking = Object.assign(Object.create(RNWLinking), {
  addEventListener: () => ({ remove() {} }),
  getInitialURL: async () => null,
  canOpenURL: async () => true,
  openSettings: async () => {},
  async openURL(url) {
    const value = String(url)
    // 自定义协议 (其他 App) 用当前窗口唤起, 网页用系统浏览器打开
    if (/^https?:/i.test(value)) {
      const opened = window.open(value, '_blank', 'noopener')
      if (opened === null && !window.navigator.standalone) return
      return
    }
    window.location.href = value
  }
})

/** 与 iOS 一致: 只有 active / background 两种状态, 并补齐 focus / blur 类事件的空订阅 */
export const AppState = {
  get currentState() {
    return document.visibilityState === 'visible' ? 'active' : 'background'
  },
  isAvailable: true,
  addEventListener(type, listener) {
    if (type !== 'change') return { remove() {} }
    return RNWAppState.addEventListener('change', listener) || { remove() {} }
  }
}

function StatusBarComponent() {
  return null
}
Object.assign(StatusBarComponent, {
  currentHeight: 0,
  setBarStyle() {},
  setBackgroundColor() {},
  setHidden() {},
  setTranslucent() {},
  setNetworkActivityIndicatorVisible() {},
  pushStackEntry: () => ({}),
  popStackEntry() {},
  replaceStackEntry: () => ({})
})
export const StatusBar = StatusBarComponent

export const InteractionManager = {
  Events: {},
  runAfterInteractions(task) {
    let cancelled = false
    const promise = new Promise(resolve => {
      setTimeout(() => {
        if (cancelled) return
        resolve(typeof task === 'function' ? task() : task?.gen?.())
      }, 0)
    })
    return {
      then: promise.then.bind(promise),
      done: promise.then.bind(promise),
      cancel: () => {
        cancelled = true
      }
    }
  },
  createInteractionHandle: () => 1,
  clearInteractionHandle() {},
  setDeadline() {}
}

export const ToastAndroid = { SHORT: 0, LONG: 1, show() {}, showWithGravity() {} }

export const PermissionsAndroid = {
  PERMISSIONS: {},
  RESULTS: { GRANTED: 'granted', DENIED: 'denied', NEVER_ASK_AGAIN: 'never_ask_again' },
  check: async () => true,
  request: async () => 'granted',
  requestMultiple: async () => ({})
}

export const DevSettings = {
  addMenuItem() {},
  reload: () => window.location.reload()
}
