import { memo } from 'react'
import type { Rect } from './panel'

const digitMasks = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f, 0x77, 0x7c, 0x39, 0x5e, 0x79, 0x71]
const segments = [
  'M10 3L13 0H44L48 3L43 8H15Z',
  'M49 5L52 8V32L49 36L44 31V10Z',
  'M49 38L52 42V66L49 69L44 64V43Z',
  'M10 71L15 66H43L48 71L44 74H13Z',
  'M9 38L14 43V64L9 69L6 66V42Z',
  'M9 5L14 10V31L9 36L6 32V8Z',
  'M10 37L15 33H43L48 37L43 41H15Z',
]

export const Parts = memo(function Parts() {
  return (
    <svg width="0" height="0" className="sk-definitions" aria-hidden="true">
      <defs>
        <linearGradient id="sk-machined" x2=".82" y2="1">
          <stop stopColor="#e7dabc" /><stop offset=".19" stopColor="#fff3d5" />
          <stop offset=".38" stopColor="#d8c9a9" /><stop offset=".56" stopColor="#d2c3a5" />
          <stop offset=".81" stopColor="#e4d5b7" /><stop offset="1" stopColor="#aa9e83" />
        </linearGradient>
        <linearGradient id="sk-bakelite" x2=".4" y2="1">
          <stop stopColor="#555452" /><stop offset=".16" stopColor="#32322e" />
          <stop offset=".62" stopColor="#1c1c1a" /><stop offset="1" stopColor="#0a0a0a" />
        </linearGradient>
        <linearGradient id="sk-track" x2="0" y2="1">
          <stop stopColor="#060605" /><stop offset=".4" stopColor="#1d1b19" />
          <stop offset=".9" stopColor="#363230" /><stop offset="1" stopColor="#11100f" />
        </linearGradient>
        <linearGradient id="sk-tooth" x2="0" y2="1">
          <stop stopColor="#8d8d86" /><stop offset=".31" stopColor="#4c4a46" />
          <stop offset=".66" stopColor="#292825" /><stop offset="1" stopColor="#11100f" />
        </linearGradient>
        <linearGradient id="sk-key-red" x2=".2" y2="1">
          <stop stopColor="#ff8c76" /><stop offset=".27" stopColor="#d7392b" />
          <stop offset=".86" stopColor="#aa2117" /><stop offset="1" stopColor="#67120d" />
        </linearGradient>
        <radialGradient id="sk-ivory" cx=".32" cy=".23" r=".8">
          <stop stopColor="#fffef9" /><stop offset=".68" stopColor="#efe7d1" />
          <stop offset=".9" stopColor="#c8baa0" /><stop offset="1" stopColor="#a99a82" />
        </radialGradient>
        <linearGradient id="sk-glass" x2=".6" y2="1">
          <stop stopColor="#ffffff" stopOpacity=".17" /><stop offset=".38" stopColor="#dbdbea" stopOpacity=".04" />
          <stop offset=".4" stopColor="#fff9ed" stopOpacity=".015" /><stop offset="1" stopColor="#bac0c4" stopOpacity=".09" />
        </linearGradient>
        <g id="sk-rivet">
          <circle cy="1" r="5.9" fill="#fff7d9" /><circle r="5.4" fill="#978e77" />
          <circle r="4.1" fill="#25241e" /><path d="M-3 2Q0 4 3 2" stroke="#685741" fill="none" />
        </g>
        <g id="sk-shuttle">
          <path d="M0 2L4 -3H28V21L24 27H0Z" fill="#080806" opacity=".67" transform="translate(2 4)" />
          <path d="M0 0L3 -3H26L26 20L23 26H0Z" fill="url(#sk-bakelite)" />
          <rect x="-1" y="-3" width="25" height="23" rx="2" fill="#131312" stroke="#10100e" />
          {[0, 4.4, 8.8, 13.2, 17.6].map(top => <rect key={top} x="0" y={top - 2} width="23" height="4.2" rx="1" fill="url(#sk-tooth)" />)}
          <path d="M0 0V17" stroke="#aaa89b" opacity=".45" />
        </g>
      </defs>
    </svg>
  )
})

function Slide({ compact }: { compact: boolean }) {
  return (
    <svg viewBox="0 0 44 110" preserveAspectRatio="none" aria-hidden="true">
      <rect x="1" y="4" width="44" height="109" rx="4" fill="#110e09" />
      <rect x="1" y="2" width="43" height="109" rx="4" fill="#736a59" />
      <rect x=".5" y=".5" width="42" height="107" rx="3" fill="url(#sk-machined)" stroke="#988d75" />
      <path d="M2 105V4Q2 2 5 2H40" stroke="#ffffec" opacity=".8" strokeWidth="2" fill="none" />
      {!compact && <><use href="#sk-rivet" x="22" y="11" /><use href="#sk-rivet" x="22" y="96" /></>}
      <rect x="8" y="23" width="28" height="65" rx="3" fill="#fff5d6" />
      <rect x="7" y="21" width="29" height="65" rx="3" fill="#766b55" />
      <rect x="9" y="24" width="26" height="61" rx="2" fill="url(#sk-track)" />
      <path d="M12 26V83M32 26V83" opacity=".4" stroke="#4f4c42" />
      <g transform="translate(8 0)"><use href="#sk-shuttle" className="sk-traveller" /></g>
    </svg>
  )
}

function Jumper({ id }: { id: string }) {
  const vertical = id === 'ja6'
  return (
    <svg viewBox={vertical ? '0 0 21 42' : '0 0 42 21'} preserveAspectRatio="none" aria-hidden="true">
      <g transform={vertical ? 'translate(21 0) rotate(90)' : ''}>
        <rect x="1" y="3" width="40" height="16" rx="2" fill={id.startsWith('ja') ? '#a43722' : '#dfd8b9'} />
        {[6, 19, 32].map(left => <rect key={left} x={left} y="8" width="5" height="5" fill="#f7d581" stroke="#6e5732" />)}
        <g className="sk-link">
          <rect x="1" y="2" width="26" height="18" rx="1" fill="#0c0b0a" />
          <rect width="25" height="16" rx="1" fill="url(#sk-bakelite)" />
          <path d="M1 1H24M2 4H23" fill="none" stroke="#827f71" />
          <path d="M6 7H10V12H6ZM17 7H21V12H17Z" fill="#0c0c0b" />
        </g>
      </g>
    </svg>
  )
}

export const SwitchBody = memo(function SwitchBody({ id }: { id: string }) {
  if (id.startsWith('j')) return <Jumper id={id} />
  if (id === 'reset:button') return (
    <svg viewBox="0 0 50 50" aria-hidden="true">
      <rect width="50" height="50" rx="3" fill="#121312" />
      <rect x="2" y="2" width="46" height="46" rx="2" fill="url(#sk-machined)" />
      <circle cx="26" cy="27" r="22" fill="#5d5244" />
      <circle cx="24" cy="22" r="21" fill="url(#sk-ivory)" className="sk-cap" />
    </svg>
  )
  if (id.startsWith('pulse:')) return (
    <svg viewBox="0 0 45 100" preserveAspectRatio="none" aria-hidden="true">
      <rect x="1" y="2" width="44" height="98" rx="3" fill="#09090a" />
      <rect width="41" height="95" rx="3" fill="url(#sk-bakelite)" stroke="#504d44" />
      <rect x="5" y="4" width="31" height="88" rx="2" fill="#0d0e0e" />
      <rect x="7" y="6" width="26" height="82" rx="2" fill="url(#sk-bakelite)" className="sk-cap" />
      <rect x="11" y="31" width="17" height="9" rx="2" fill="url(#sk-key-red)" className="sk-cap" />
    </svg>
  )
  return <Slide compact={/^(kd|ua|mk|lddr|prog):/.test(id)} />
})

export function SevenSegment({ rect, value }: { rect: Rect; value: number }) {
  const [left, top, width, height] = rect
  return (
    <g transform={'translate(' + left + ' ' + top + ') scale(' + width / 64 + ' ' + height / 94 + ')'}>
      <rect x="-2" y="-1" width="68" height="100" rx="2" fill="#14100e" />
      <rect x="-2" y="-2" width="67" height="99" rx="2" fill="url(#sk-machined)" />
      <rect width="64" height="94" rx="2" fill="#1c1213" stroke="#090909" />
      <g transform="translate(1 10)">
        {segments.map((path, index) => <path key={path} d={path} className={digitMasks[value] & (1 << index) ? 'sk-lit' : undefined} />)}
      </g>
      <circle cx="58" cy="80" r="3.5" />
      <rect width="64" height="94" rx="2" fill="url(#sk-glass)" />
    </g>
  )
}
