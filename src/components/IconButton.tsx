import type { ButtonHTMLAttributes } from 'react'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  shortcut?: string
  active?: boolean
}

export function IconButton({ label, shortcut, active, className = '', children, ...rest }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      aria-pressed={active}
      className={`grid h-8 w-8 place-items-center rounded-md text-muted transition-colors hover:bg-hover hover:text-ink ${
        active ? 'bg-hover text-ink' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
