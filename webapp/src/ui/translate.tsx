/** 翻译面板 */
import { useQuery } from '../lib/query'
import { settings } from '../lib/settings'
import { translate } from '../lib/sources'
import { Status } from './common'
import { openOverlay, Sheet } from './overlay'

const KANA = /[\u3040-\u30ff\uac00-\ud7af]/
const HAN = /[\u4e00-\u9fff]/

/** 含假名、谚文或没有汉字的文字 */
export const isForeign = (text: string) =>
  KANA.test(text) || (!HAN.test(text) && /[a-z]{3}/i.test(text))

export const showTranslation = (text: string) =>
  openOverlay(close => <Translation text={text} onClose={close} />)

function Translation({ text, onClose }: { text: string; onClose: () => void }) {
  const source = settings.value.baiduAppId ? '百度翻译' : 'MyMemory'
  const query = useQuery(`translate|${source}|${text}`, () => translate(text), {
    ttl: 30 * 24 * 60 * 60 * 1000
  })
  return (
    <Sheet title={`翻译 · ${source}`} onClose={onClose}>
      <div class='sheet-body bbcode translation'>{query.data ?? <Status {...query} />}</div>
    </Sheet>
  )
}
