import map from '../../public/skeuo/map.json'

import type { RefObject } from 'react'
import type { Camera } from './Board'

export function PanelLocation({ ids, label, camera }: { ids: string[]; label: string; camera: RefObject<Camera | null> }) {
  const rectangles = [
    ...map.switches.filter(item => ids.includes(item.id)).map(item => item.rect),
    ...map.leds.filter(item => ids.includes(item.id)).map(item => [item.center[0] - item.radius, item.center[1] - item.radius, item.radius * 2, item.radius * 2]),
    ...(ids.includes('output') ? Object.values(map.digits).map(item => item.rect) : []),
  ]
  if (!rectangles.length) return null
  const left = Math.min(...rectangles.map(rect => rect[0]))
  const top = Math.min(...rectangles.map(rect => rect[1]))
  const right = Math.max(...rectangles.map(rect => rect[0] + rect[2]))
  const bottom = Math.max(...rectangles.map(rect => rect[1] + rect[3]))
  return <figure className="sk-control-location">
    <div className="sk-board-thumbnail" style={{ aspectRatio: map.image.width / map.image.height }} role="img" aria-label={'红框标出' + label + '的位置'}>
      <img src={import.meta.env.BASE_URL + 'skeuo/vector-panel.svg'} alt="" />
      <i style={{ left: left / map.image.width * 100 + '%', top: top / map.image.height * 100 + '%', width: (right - left) / map.image.width * 100 + '%', height: (bottom - top) / map.image.height * 100 + '%' }} />
    </div>
    <figcaption>{label}<button type="button" className="sk-find-controls" onClick={() => camera.current?.locate(ids)}>在实验箱上定位 ↗</button></figcaption>
  </figure>
}
