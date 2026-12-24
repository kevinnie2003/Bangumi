/** 自定义放送时间 */
import { useState } from 'preact/hooks'
import { airTime, customAirTimes, weekdayOf } from '../lib/onair'
import { openOverlay, Sheet, toast } from './overlay'

const LABELS = ['', '一', '二', '三', '四', '五', '六', '日']

export const editAirTime = (id: number, title: string, airAt?: number) =>
  openOverlay(close => <Editor id={id} title={title} airAt={airAt} onClose={close} />)

function Editor({
  id,
  title,
  airAt,
  onClose
}: {
  id: number
  title: string
  airAt?: number
  onClose: () => void
}) {
  const [weekday, setWeekday] = useState(airAt ? weekdayOf(airAt) : weekdayOf(Date.now()))
  const [time, setTime] = useState(airTime(airAt) || '22:00')

  const save = (value: [number, number, number] | null, close: () => void) => {
    const { [id]: _, ...rest } = customAirTimes.value
    customAirTimes.value = value ? { ...rest, [id]: value } : rest
    toast(value ? '已保存' : '已恢复默认')
    close()
  }

  return (
    <Sheet title={`放送时间 · ${title}`} onClose={onClose}>
      {close => (
        <div class='sheet-body manage'>
          <div class='segments'>
            {LABELS.slice(1).map((label, index) => (
              <button
                key={label}
                data-active={index + 1 === weekday}
                onClick={() => setWeekday(index + 1)}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            class='field'
            type='time'
            aria-label='时间'
            value={time}
            onInput={event => setTime(event.currentTarget.value)}
          />
          <div class='row gap'>
            <button class='button' onClick={() => save(null, close)}>
              恢复默认
            </button>
            <span class='grow' />
            <button
              class='button button-main'
              disabled={!time}
              onClick={() => {
                const [hour, minute] = time.split(':').map(Number)
                save([weekday, hour, minute], close)
              }}
            >
              保存
            </button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
