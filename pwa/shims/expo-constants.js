/**
 * expo-constants 替身: 状态栏高度取自安全区
 */
import { getInsets } from '../runtime/safe-area'

const Constants = {
  appOwnership: null,
  executionEnvironment: 'standalone',
  isDevice: true,
  platform: { ios: {} },
  expoConfig: null,
  statusBarHeight: getInsets().top,
  getWebViewUserAgentAsync: async () => navigator.userAgent
}

export const ExecutionEnvironment = {
  Bare: 'bare',
  Standalone: 'standalone',
  StoreClient: 'storeClient'
}

export default Constants
