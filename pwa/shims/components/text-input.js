/**
 * TextInput 替身
 *
 * - selection 只在由代码设定时生效: 上游把 onSelectionChange 上报的光标原样传回 selection, react-native-web 会将其重新写入输入框,
 *   此时文字已改变, 光标会回到输入前的位置
 * - pointerEvents='box-none' 在 iOS 上仍可点按输入框, 对应到网页上为默认值
 */
import { forwardRef, useCallback, useRef } from 'react'
import { TextInput as RNWTextInput } from 'react-native-web'

const TextInput = forwardRef(function TextInput(
  { selection, onSelectionChange, pointerEvents, ...props },
  ref
) {
  /** 由输入框上报过的光标对象 */
  const reported = useRef(null)
  if (!reported.current) reported.current = new WeakSet()

  const handleSelectionChange = useCallback(
    event => {
      reported.current.add(event.nativeEvent.selection)
      onSelectionChange?.(event)
    },
    [onSelectionChange]
  )

  return (
    <RNWTextInput
      ref={ref}
      {...props}
      pointerEvents={pointerEvents === 'box-none' ? undefined : pointerEvents}
      selection={selection && !reported.current.has(selection) ? selection : undefined}
      onSelectionChange={onSelectionChange ? handleSelectionChange : undefined}
    />
  )
})

TextInput.State = RNWTextInput.State

export default TextInput
