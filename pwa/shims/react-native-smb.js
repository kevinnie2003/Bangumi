/**
 * react-native-smb 替身: 浏览器无法建立 SMB 连接
 */
export default class SMBClient {
  constructor(_options, callback) {
    callback?.({ success: false, message: '网页版不支持 SMB' })
  }
  on() {}
  list(_path, callback) {
    callback?.({ success: false, message: '网页版不支持 SMB' })
  }
  disconnect() {}
}
