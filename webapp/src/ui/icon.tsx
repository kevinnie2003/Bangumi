import {
  mdiAccountOutline,
  mdiArrowLeft,
  mdiBellOutline,
  mdiBookOpenPageVariantOutline,
  mdiCalendarBlankOutline,
  mdiChartBar,
  mdiCheck,
  mdiCheckCircleOutline,
  mdiChevronDown,
  mdiChevronRight,
  mdiChevronUp,
  mdiClockOutline,
  mdiClose,
  mdiCloseCircle,
  mdiCogOutline,
  mdiDotsHorizontal,
  mdiDotsVertical,
  mdiEmailOutline,
  mdiEmoticonOutline,
  mdiEyeOffOutline,
  mdiFolderOutline,
  mdiFormatBold,
  mdiFormatItalic,
  mdiFormatStrikethrough,
  mdiFormatUnderline,
  mdiHeart,
  mdiHeartOutline,
  mdiHomeOutline,
  mdiImageOutline,
  mdiKeyboardOutline,
  mdiLinkVariant,
  mdiLogout,
  mdiMagnify,
  mdiMenu,
  mdiMessageOutline,
  mdiMinus,
  mdiOpenInNew,
  mdiPencil,
  mdiPlus,
  mdiReplyOutline,
  mdiSend,
  mdiSort,
  mdiStar,
  mdiStarHalfFull,
  mdiStarOutline,
  mdiTagOutline,
  mdiViewGridOutline,
  mdiViewListOutline
} from '@mdi/js'

const PATHS = {
  account: mdiAccountOutline,
  back: mdiArrowLeft,
  bell: mdiBellOutline,
  bold: mdiFormatBold,
  book: mdiBookOpenPageVariantOutline,
  calendar: mdiCalendarBlankOutline,
  chart: mdiChartBar,
  check: mdiCheck,
  'check-circle': mdiCheckCircleOutline,
  clear: mdiCloseCircle,
  clock: mdiClockOutline,
  close: mdiClose,
  down: mdiChevronDown,
  emoji: mdiEmoticonOutline,
  external: mdiOpenInNew,
  folder: mdiFolderOutline,
  grid: mdiViewGridOutline,
  heart: mdiHeart,
  'heart-outline': mdiHeartOutline,
  home: mdiHomeOutline,
  image: mdiImageOutline,
  italic: mdiFormatItalic,
  keyboard: mdiKeyboardOutline,
  link: mdiLinkVariant,
  list: mdiViewListOutline,
  logout: mdiLogout,
  mail: mdiEmailOutline,
  mask: mdiEyeOffOutline,
  menu: mdiMenu,
  message: mdiMessageOutline,
  minus: mdiMinus,
  more: mdiDotsHorizontal,
  'more-vertical': mdiDotsVertical,
  pencil: mdiPencil,
  plus: mdiPlus,
  reply: mdiReplyOutline,
  right: mdiChevronRight,
  search: mdiMagnify,
  send: mdiSend,
  settings: mdiCogOutline,
  sort: mdiSort,
  star: mdiStar,
  'star-half': mdiStarHalfFull,
  'star-outline': mdiStarOutline,
  strike: mdiFormatStrikethrough,
  tag: mdiTagOutline,
  underline: mdiFormatUnderline,
  up: mdiChevronUp
}

export type IconName = keyof typeof PATHS

export const Icon = ({
  name,
  size = 24,
  class: className
}: {
  name: IconName
  size?: number
  class?: string
}) => (
  <svg
    class={className}
    width={size}
    height={size}
    viewBox='0 0 24 24'
    fill='currentColor'
    aria-hidden='true'
  >
    <path d={PATHS[name]} />
  </svg>
)
