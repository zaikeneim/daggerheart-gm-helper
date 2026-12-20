import type { ReactNode } from 'react'
import { GAME_GLYPHS, isGameIconName, type GameGlyph, type GameIconName, utilityLabels } from './gameGlyphs.ts'
import './icons.css'

/**
 * Icone dei pulsanti: SVG in linea col colore del testo, uguali su ogni sistema (le emoji
 * cambiano da un dispositivo all'altro e i lettori di schermo le leggono ad alta voce).
 * Sono decorative: il nome del pulsante sta nel testo o in aria-label.
 */
const PATHS = {
  dice: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <circle cx="8" cy="8" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="16" cy="16" r="1.2" fill="currentColor" />
    </>
  ),
  book: (
    <>
      <path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z" />
      <path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z" />
    </>
  ),
  screen: (
    <>
      <rect x="2" y="4" width="20" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  rest: (
    <>
      <path d="M3 20 12 4l9 16z" />
      <path d="M12 20v-6l-3 6M12 14l3 6" />
    </>
  ),
  import: <path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" />,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" />,
  print: (
    <>
      <path d="M6 8V3h12v5" />
      <rect x="3" y="8" width="18" height="8" rx="2" />
      <path d="M7 13h10v8H7z" />
    </>
  ),
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </>
  ),
  check: <path d="m5 12 5 5 9-10" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  archive: (
    <>
      <rect x="3" y="4" width="18" height="5" rx="1" />
      <path d="M5 9v11h14V9M10 13h4" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3" />
    </>
  ),
  text: <path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4" />,
  scissors: (
    <>
      <circle cx="6" cy="7" r="2.5" />
      <circle cx="6" cy="17" r="2.5" />
      <path d="M8 8.5 20 18M8 15.5 20 6" />
    </>
  ),
  external: <path d="M14 4h6v6M20 4 10 14M18 14v6H4V6h6" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" />
    </>
  ),
  chat: <path d="M4 5h16v10H9l-5 4z" />,
  music: (
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </>
  ),
  play: <path d="M7 4v16l13-8z" />,
  pause: <path d="M7 4h3v16H7zM14 4h3v16h-3z" />,
  stop: <rect x="5" y="5" width="14" height="14" rx="1" />,
  next: <path d="M5 4v16l10-8zM18 4v16" />,
  volume: <path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12" />,
  mute: <path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6" />,
  question: <><path d="M4 4h16v12H9l-5 4z" /><path d="M10 9a2 2 0 1 1 3 1.7c-.8.5-1 1-1 1.6M12 15h.01" /></>,
  anchor: <><path d="M12 5v15M9 8h6M5 14a7 7 0 0 0 14 0M3 13l2 1 2-1M17 13l2 1 2-1" /><circle cx="12" cy="4" r="2" /></>,
  signpost: <path d="M12 21V3M5 6h14l2 3-2 3H5l-2-3zM7 15h11l-2 3H5l-2-1.5z" />,
  eye: <><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="2.5" /></>,
  turn: <path d="M5 20V11a5 5 0 0 1 5-5h9M15 2l4 4-4 4" />,
  swords: <path d="M4 3l16 16M20 3L4 19M3 2l4 1-4 4zM21 2l-4 1 4 4zM5 16l-3 3M19 16l3 3" />,
  optional: <><circle cx="12" cy="12" r="9" strokeDasharray="2 3" /><path d="M12 8v8M8 12h8" /></>,
  coin: <><circle cx="12" cy="12" r="9" /><path d="M15 9c-.6-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2 0 3 6 1 6 4 0 1.4-1.4 2.5-3.2 2.5-1.3 0-2.4-.6-3-1.5M12 5v14" /></>,
  mask: <><path d="M4 4c5 2 11 2 16 0v9c0 4-3.5 7-8 8s-8-3-8-8z" /><path d="M7 11h3M14 11h3M9 16c2 1 4 1 6 0" /></>,
  flame: <path d="M12 22c-4 0-7-3-7-7 0-3 2-5 3-7 .2 3 2 4 2 4 1-3 3-6 3-9 5 4 6 8 6 12 0 4-3 7-7 7z" />,
  door: <><path d="M4 4h16v16H4zM9 20V6l7-1v15M13 13h.01" /></>,
  hourglass: <path d="M6 3h12M6 21h12M7 3c0 5 3 6 5 9-2 3-5 4-5 9M17 3c0 5-3 6-5 9 2 3 5 4 5 9M8 7l8 0M8 18h8" />,
  cube: <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10" />,
  tree: <path d="M12 22v-6M8 22h8M12 2 5 11h3l-4 5h16l-4-5h3z" />,
  leaf: <><path d="M21 3C11 3 4 7 4 15a6 6 0 0 0 6 6c8 0 11-7 11-18z" /><path d="M5 20c3-5 7-8 13-11" /></>,
  flag: <path d="M5 22V3M5 4c5-2 8 2 14 0v10c-6 2-9-2-14 0" />,
  map: <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16" />,
  search: <><circle cx="10" cy="10" r="6.5" /><path d="m15 15 6 6" /></>,
  sidebar: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>,
  expand: <path d="M14 3h7v7M21 3l-7 7M10 21H3v-7m0 7 7-7" />,
  collapse: <path d="M21 3l-7 7m0-7v7h7M3 21l7-7m-7 0h7v7" />,
  list: <path d="M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13" />,
  grid: <path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z" />,
  close: <path d="m5 5 14 14m0-14L5 19" />,
  previous: <path d="m15 5-7 7 7 7" />,
  forward: <path d="m9 5 7 7-7 7" />,
  star: <path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z" />,
  pending: <circle cx="12" cy="12" r="6" />,
} satisfies Record<keyof typeof utilityLabels, ReactNode>

export type IconName = keyof typeof PATHS | GameIconName
export type IconState = 'active' | 'inactive' | 'disabled' | 'warning' | 'selected'
export type IconVariant = 'outline' | 'filled'
interface IconProps {
  name: IconName
  /** Omettere quando il controllo o il testo vicino fornisce già il nome. */
  label?: true | string
  tooltip?: boolean
  variant?: IconVariant
  state?: IconState
}

export function Icon({ name, label, tooltip, variant = 'outline', state }: IconProps) {
  const glyph: GameGlyph | undefined = isGameIconName(name) ? GAME_GLYPHS[name] : undefined
  const utility = Object.hasOwn(PATHS, name) ? name as keyof typeof PATHS : 'question'
  const iconLabel = glyph?.label ?? utilityLabels[utility]
  const accessibleName = label === true ? iconLabel : label
  return (
    <svg className="icon" data-icon={name} data-icon-state={state} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={glyph ? 1.65 : 2} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden={accessibleName ? undefined : true} role={accessibleName ? 'img' : undefined}
      aria-label={accessibleName} focusable="false">
      {tooltip && <title>{glyph?.description ?? iconLabel}</title>}
      {glyph ? <path d={glyph.path} /> : PATHS[utility]}
      {variant === 'filled' && glyph?.accent && <path d={glyph.accent} fill="currentColor" stroke="none" />}
    </svg>
  )
}
