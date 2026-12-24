/** 第三方公开数据: 预览图、圣地巡礼、翻译、资讯 */
import { direct, ensureOk, proxied } from './http'
import { md5 } from './md5'
import { settings } from './settings'
import type { SiteLink } from './onair'
import type { Subject } from './types'

const json = async <T>(response: Response, url: string) =>
  (await (await ensureOk(response, url)).json()) as T

// ---------------------------------------------------------------- 预览图

export interface Preview {
  image: string
  thumb: string
  label: string
}

const https = (url: string) => url.replace(/^http:/, 'https:')

async function bilibiliPreviews(mediaId: string): Promise<Preview[]> {
  const base = 'https://api.bilibili.com/pgc'
  const reviewUrl = `${base}/review/user?media_id=${mediaId}`
  const review = await json<{ result?: { media?: { season_id: number } } }>(
    await proxied(reviewUrl),
    reviewUrl
  )
  const seasonId = review.result?.media?.season_id
  if (!seasonId) return []
  const sectionUrl = `${base}/web/season/section?season_id=${seasonId}`
  const section = await json<{
    result?: { main_section?: { episodes: { cover: string; title: string; long_title: string }[] } }
  }>(await proxied(sectionUrl), sectionUrl)
  return (section.result?.main_section?.episodes || []).map(item => {
    const image = https(item.cover)
    return {
      image: `${image}@1280w_720h_1c.webp`,
      thumb: `${image}@480w_270h_1c.webp`,
      label: `${item.title} ${item.long_title}`.trim()
    }
  })
}

const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

async function steamAppId({ infobox, name, nameCN }: Subject) {
  const links = infobox.flatMap(({ values }) => values.map(({ v }) => v)).join(' ')
  const linked = links.match(/store\.steampowered\.com\/app\/(\d+)/)?.[1]
  if (linked) return linked
  const names = [name, nameCN].filter(Boolean)
  for (const term of names) {
    const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
      term
    )}&l=schinese&cc=CN`
    const { items = [] } = await json<{ items?: { id: number; name: string }[] }>(
      await proxied(url),
      url
    )
    // 名称完全一致才视为同一游戏
    const found = items.find(item => names.some(value => normalize(value) === normalize(item.name)))
    if (found) return String(found.id)
  }
  return ''
}

async function steamPreviews(subject: Subject): Promise<Preview[]> {
  const id = await steamAppId(subject)
  if (!id) return []
  const url = `https://store.steampowered.com/api/appdetails?appids=${id}&l=schinese&filters=screenshots`
  const result = await json<
    Record<string, { data?: { screenshots?: { path_thumbnail: string; path_full: string }[] } }>
  >(await proxied(url), url)
  return (result[id]?.data?.screenshots || []).map(item => ({
    image: item.path_full,
    thumb: item.path_thumbnail,
    label: ''
  }))
}

export async function fetchPreviews(subject: Subject, sites: SiteLink[]) {
  if (subject.type === 4) return steamPreviews(subject)
  const site = sites.find(item => item.site.startsWith('bilibili'))
  return site ? bilibiliPreviews(site.id) : []
}

// ---------------------------------------------------------------- 圣地巡礼

export interface Pilgrimage {
  city: string
  points: { id: string; name: string; image: string; episode?: number; geo: [number, number] }[]
  total: number
}

/** 没有巡礼数据时为 null */
export async function fetchPilgrimage(id: number): Promise<Pilgrimage | null> {
  const url = `https://api.anitabi.cn/bangumi/${id}/lite`
  const response = await direct(url)
  if (response.status === 404) return null
  const data = await json<{
    city?: string
    pointsLength?: number
    litePoints?: {
      id: string
      cn?: string
      name: string
      image?: string
      ep?: number
      geo: [number, number]
    }[]
  }>(response, url)
  const points = (data.litePoints || []).map(item => ({
    id: item.id,
    name: item.cn || item.name,
    image: item.image || '',
    episode: item.ep,
    geo: item.geo
  }))
  if (!points.length) return null
  return { city: data.city || '', points, total: data.pointsLength || points.length }
}

export const pilgrimageUrl = (id: number) => `https://anitabi.cn/map?bangumiId=${id}`

// ---------------------------------------------------------------- 翻译

const CHUNK_LENGTH = 450

/** 按句子拆成不超过长度限制的段落 */
export function splitText(text: string, limit = CHUNK_LENGTH) {
  const chunks: string[] = []
  text.split(/(?<=[。！？!?\n])/).forEach(sentence => {
    let rest = sentence
    const last = chunks[chunks.length - 1]
    if (last !== undefined && last.length + rest.length <= limit) {
      chunks[chunks.length - 1] = last + rest
      return
    }
    while (rest.length > limit) {
      chunks.push(rest.slice(0, limit))
      rest = rest.slice(limit)
    }
    if (rest) chunks.push(rest)
  })
  return chunks
}

const hasKana = (text: string) => /[\u3040-\u30ff]/.test(text)
const hasHangul = (text: string) => /[\uac00-\ud7af]/.test(text)

async function translateWithBaidu(text: string) {
  const { baiduAppId, baiduKey } = settings.value
  const salt = String(Date.now())
  const sign = md5(baiduAppId + text + salt + baiduKey)
  const params = new URLSearchParams({
    q: text,
    from: 'auto',
    to: 'zh',
    appid: baiduAppId,
    salt,
    sign
  })
  const url = 'https://fanyi-api.baidu.com/api/trans/vip/translate'
  const response = await proxied(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  })
  const data = await json<{ trans_result?: { dst: string }[]; error_msg?: string }>(response, url)
  if (!data.trans_result) throw new Error(`翻译失败: ${data.error_msg || '请检查百度翻译账号'}`)
  return data.trans_result.map(({ dst }) => dst).join('\n')
}

async function translateWithMyMemory(text: string) {
  const source = hasKana(text) ? 'ja' : hasHangul(text) ? 'ko' : 'en'
  const results: string[] = []
  for (const chunk of splitText(text)) {
    if (!chunk.trim()) {
      results.push(chunk)
      continue
    }
    const params = new URLSearchParams({ q: chunk, langpair: `${source}|zh-CN` })
    const url = `https://api.mymemory.translated.net/get?${params}`
    const response = await direct(url)
    // 按网络地址计算每天的免费额度
    if (response.status === 429) {
      throw new Error('今天的免费翻译额度已用完, 可以在设置中改用自己的百度翻译账号')
    }
    const data = await json<{
      responseStatus: number | string
      responseData: { translatedText: string }
    }>(response, url)
    if (Number(data.responseStatus) !== 200) throw new Error('翻译失败, 请稍后再试')
    results.push(data.responseData.translatedText)
  }
  return results.join('')
}

export const translate = (text: string) =>
  settings.value.baiduAppId && settings.value.baiduKey
    ? translateWithBaidu(text)
    : translateWithMyMemory(text)

// ---------------------------------------------------------------- 资讯

export interface News {
  id: string
  title: string
  summary: string
  time: number
}

export async function fetchNews(): Promise<News[]> {
  const url = 'https://www.gcores.com/rss'
  const text = await (await ensureOk(await proxied(url), url)).text()
  const document = new DOMParser().parseFromString(text, 'text/xml')
  return Array.from(document.querySelectorAll('item'), item => {
    const valueOf = (name: string) => item.querySelector(name)?.textContent?.trim() || ''
    const html = new DOMParser().parseFromString(valueOf('description'), 'text/html')
    return {
      id: valueOf('link'),
      title: valueOf('title'),
      summary: (html.body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      time: Date.parse(valueOf('pubDate')) / 1000 || 0
    }
  }).filter(({ id }) => /^https:\/\//.test(id))
}
