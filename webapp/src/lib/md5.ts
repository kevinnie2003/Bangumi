/** 百度翻译接口要求的 MD5 签名 */
const SHIFTS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
const TABLE = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32))

export function md5(text: string) {
  const bytes = new TextEncoder().encode(text)
  const size = (((bytes.length + 8) >> 6) + 1) * 64
  const view = new DataView(new ArrayBuffer(size))
  bytes.forEach((byte, index) => view.setUint8(index, byte))
  view.setUint8(bytes.length, 0x80)
  view.setUint32(size - 8, bytes.length * 8, true)

  let state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  for (let offset = 0; offset < size; offset += 64) {
    let [a, b, c, d] = state
    for (let i = 0; i < 64; i++) {
      const round = i >> 4
      const [mix, word] = [
        [(b & c) | (~b & d), i],
        [(d & b) | (~d & c), (5 * i + 1) % 16],
        [b ^ c ^ d, (3 * i + 5) % 16],
        [c ^ (b | ~d), (7 * i) % 16]
      ][round]
      const sum = (a + mix + TABLE[i] + view.getUint32(offset + word * 4, true)) | 0
      const shift = SHIFTS[round * 4 + (i % 4)]
      ;[a, d, c, b] = [d, c, b, (b + ((sum << shift) | (sum >>> (32 - shift)))) | 0]
    }
    state = [state[0] + a, state[1] + b, state[2] + c, state[3] + d].map(value => value | 0)
  }
  const result = new DataView(new ArrayBuffer(16))
  state.forEach((value, index) => result.setUint32(index * 4, value, true))
  return Array.from(new Uint8Array(result.buffer), byte => byte.toString(16).padStart(2, '0')).join(
    ''
  )
}
