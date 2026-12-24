/** 本地存储与朗读: 连接中断后重试, 音色缺失时的选择 */
import assert from 'node:assert/strict'
import { test } from 'node:test'

/** 最小的 IndexedDB 替身, failures 为接下来要中断的事务数 */
const data = new Map()
let failures = 0
let failureName = 'UnknownError'
let opened = 0

globalThis.indexedDB = {
  open() {
    opened += 1
    const request = {
      result: {
        transaction() {
          const failed = failures > 0
          if (failed) failures -= 1
          const jobs = []
          const add = job => {
            const request = {}
            jobs.push(() => (request.result = job()))
            return request
          }
          const transaction = {
            objectStore: () => ({
              get: key => add(() => data.get(key)),
              put: (value, key) => add(() => void data.set(key, value)),
              delete: key => add(() => void data.delete(key))
            })
          }
          setTimeout(() => {
            if (failed) {
              transaction.error = Object.assign(new Error('lost'), { name: failureName })
              transaction.onabort()
              return
            }
            jobs.forEach(job => job())
            transaction.oncomplete()
          })
          return transaction
        }
      }
    }
    setTimeout(() => request.onsuccess())
    return request
  }
}

const { default: storage } = await import('../shims/@react-native-async-storage/async-storage.js')

test('读写途中连接中断时重新打开并重试, 且保持写入顺序', async () => {
  await storage.setItem('a', '0')
  assert.equal(opened, 1)

  failures = 2
  await Promise.all([storage.setItem('a', '1'), storage.setItem('a', '2')])
  assert.equal(opened, 2)
  assert.equal(await storage.getItem('a'), '2')

  failures = 1
  assert.equal(await storage.getItem('a'), '2')
})

test('持续失败或空间不足时抛出错误', async () => {
  failures = 2
  await assert.rejects(storage.setItem('b', '1'), { name: 'UnknownError' })
  assert.equal(await storage.getItem('b'), null)

  const before = opened
  failures = 1
  failureName = 'QuotaExceededError'
  await assert.rejects(storage.setItem('b', '1'), { name: 'QuotaExceededError' })
  assert.equal(opened, before)
})

test('找不到指定音色时使用同语言音色, 并同步开始朗读', async () => {
  const spoken = []
  let voices = []
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text
    }
  }
  globalThis.window = {
    speechSynthesis: { getVoices: () => voices, speak: item => spoken.push(item) }
  }
  const { speak } = await import('../shims/expo-speech.js')
  const options = { voice: 'com.apple.voice.compact.ja-JP.Kyoko', language: 'ja-JP' }

  speak('あ', options)
  assert.equal(spoken[0].lang, 'ja-JP')
  assert.equal(spoken[0].voice, undefined)

  voices = [
    { voiceURI: 'Majed', lang: 'ar-001' },
    { voiceURI: 'O-Ren', lang: 'ja-JP' }
  ]
  speak('い', options)
  assert.equal(spoken[1].voice.voiceURI, 'O-Ren')

  voices.push({ voiceURI: options.voice, lang: 'ja-JP' })
  speak('う', options)
  assert.equal(spoken[2].voice.voiceURI, options.voice)
})
