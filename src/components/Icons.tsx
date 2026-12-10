import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement>

function Svg({ children, ...p }: P) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...p}
    >
      {children}
    </svg>
  )
}

export const IconSidebar = (p: P) => (
  <Svg {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="M9 4.5v15" />
  </Svg>
)
export const IconLibrary = (p: P) => (
  <Svg {...p}>
    <path d="M5 4.5h3v15H5zM10.5 4.5h3v15h-3z" />
    <path d="m16 5.2 2.9-.8 3.6 14.4-2.9.8z" transform="translate(-2.5 0)" />
  </Svg>
)
export const IconSearch = (p: P) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6" />
    <path d="m20 20-4.5-4.5" />
  </Svg>
)
export const IconBookmark = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg {...p}>
    <path d="M7 4.5h10v15l-5-3.5-5 3.5z" fill={filled ? 'currentColor' : 'none'} />
  </Svg>
)
export const IconType = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 18 8 6l4.5 12M5.2 14h5.6" />
    <path d="M15 12.5c.5-1 1.5-1.5 2.6-1.5 1.6 0 2.9 1 2.9 2.7V18m0-3.2c-.7-.5-1.6-.8-2.6-.8-1.5 0-2.6.8-2.6 2s1 2 2.3 2c1.4 0 2.4-.8 2.9-1.6" />
  </Svg>
)
export const IconTheme = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="7.5" />
    <path d="M12 4.5a7.5 7.5 0 0 0 0 15z" fill="currentColor" />
  </Svg>
)
export const IconFocus = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15" />
  </Svg>
)
export const IconOpen = (p: P) => (
  <Svg {...p}>
    <path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z" />
    <path d="M14 3.5v5h5M12 17v-6M9.5 13.5 12 11l2.5 2.5" />
  </Svg>
)
export const IconChevron = (p: P) => (
  <Svg {...p}>
    <path d="m9 6 6 6-6 6" />
  </Svg>
)
export const IconClose = (p: P) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
)
export const IconUp = (p: P) => (
  <Svg {...p}>
    <path d="m6 15 6-6 6 6" />
  </Svg>
)
export const IconDown = (p: P) => (
  <Svg {...p}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
)
