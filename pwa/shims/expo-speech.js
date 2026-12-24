/**
 * expo-speech 替身: 用系统语音朗读
 *  - iOS 要求在点按时同步开始朗读, 不等待音色列表加载
 *  - 找不到指定音色时使用同语言的音色, 都没有时只指定语言
 */
const getVoices = () => window.speechSynthesis?.getVoices() || []

const findVoice = (id, language) => {
  const voices = getVoices()
  const normalize = value =>
    String(value || '')
      .replace('_', '-')
      .toLowerCase()
  const target = normalize(language)
  return (
    voices.find(item => id && item.voiceURI === id) ||
    voices.find(item => target && normalize(item.lang) === target) ||
    voices.find(item => target && normalize(item.lang).startsWith(target.split('-')[0]))
  )
}

export function speak(text, { voice, language, rate, pitch, volume, onDone, onError } = {}) {
  if (!window.speechSynthesis) return

  const utterance = new SpeechSynthesisUtterance(text)
  if (language) utterance.lang = language
  const matched = findVoice(voice, language)
  if (matched) utterance.voice = matched
  if (rate) utterance.rate = rate
  if (pitch) utterance.pitch = pitch
  if (volume !== undefined) utterance.volume = volume
  utterance.onend = () => onDone?.()
  utterance.onerror = event => onError?.(new Error(event.error))
  window.speechSynthesis.speak(utterance)
}

export const stop = async () => window.speechSynthesis?.cancel()

export const isSpeakingAsync = async () => !!window.speechSynthesis?.speaking

export const getAvailableVoicesAsync = async () =>
  getVoices().map(({ voiceURI, name, lang }) => ({
    identifier: voiceURI,
    name,
    language: lang,
    quality: 'Default'
  }))
