import type { LabAction } from '../labs'
import type { RefObject } from 'react'
import { actionControls, actionTeaching } from '../learning'
import type { BoardSnapshot, ProgMode } from '../sim/board'
import map from '../../public/skeuo/map.json'
import { SwitchBody } from './Parts'
import { signalName, switchLabel, switchValue } from './panel'
import type { Camera } from './Board'
import { PanelLocation } from './PanelLocation'
import { SignalReading } from './SignalReadings'

function targetValue(action: LabAction, id: string): number | ProgMode {
  switch (action.type) {
    case 'kd': case 'ua': case 'mk': return (action.value >>> Number(id.split(':')[1])) & 1
    case 'main': case 'lddr3': case 'lddr4': case 'swc': case 'swa': case 'prog': return action.value
    case 'micro': case 'ja4': case 'carryHigh': return Number(action.value)
    case 'runMode': return Number(action.value === 'continuous')
    case 'runControl': return Number(action.value === 'run')
    default: return 0
  }
}

function SwitchPicture({ id, value }: { id: string; value: number | ProgMode }) {
  return <span className={'sk-switch sk-instruction-switch sk-' + id.split(':')[0]} data-value={value} aria-hidden="true"><SwitchBody id={id} /></span>
}

export function GuideDiagram({ action, snapshot, camera }: { action: LabAction; snapshot: BoardSnapshot; camera: RefObject<Camera | null> }) {
  const ids = actionControls(action)
  const controls = map.switches.filter(control => ids.includes(control.id)).sort((a, b) => a.rect[0] - b.rect[0])
  const teaching = actionTeaching(action)
  const bank = action.type === 'kd' || action.type === 'ua' || action.type === 'mk'
  const momentary = action.type === 'pulse' || action.type === 'pulses' || action.type === 'reset'
  const pictures = controls
  const pending = controls.filter(control => switchValue(control.id, snapshot) !== targetValue(action, control.id)).length
  if (!controls.length) return null
  const [x, y] = controls[0].rect
  const column = x < map.image.width / 3 ? '左' : x > map.image.width * 2 / 3 ? '右' : '中'
  const row = y < map.image.height / 3 ? '上方' : y > map.image.height * 2 / 3 ? '下方' : '部'
  const label = bank ? signalName(controls[0].id) + '–' + signalName(controls[controls.length - 1].id) : controls.map(control => signalName(control.id)).join('、')
  return <div className="sk-instruction-figure">
    <PanelLocation ids={ids} label={column + row + ' · ' + label} camera={camera} />
    {bank ? <>
      <p className="sk-picture-caption">目标位置　↑ 1　↓ 0</p>
      <div className="sk-bit-pictures" role="group" aria-label={teaching.label + '目标开关图'}>{pictures.map(({ id }) => {
        const current = switchValue(id, snapshot)
        const target = targetValue(action, id)
        const ready = current === target
        return <div key={id} data-ready={ready} aria-label={signalName(id) + '当前' + current + '，目标' + target}>
          <b>{signalName(id)}</b><SwitchPicture id={id} value={target} /><strong>{target}</strong><small>{ready ? '✓' : current + ' → ' + target}</small>
        </div>
      })}</div>
      <p className="sk-picture-caption">{pending ? '还需拨动圈出的 ' + pending + ' 个开关' : '✓ 开关已对齐'}</p>
    </> : <div className="sk-single-pictures">{pictures.map(({ id }) => <div key={id}>
      {!momentary && <><div><small>当前</small><SwitchPicture id={id} value={switchValue(id, snapshot)} /><b>{switchLabel(id, switchValue(id, snapshot))}</b></div><span aria-hidden="true">→</span></>}
      <div><small>{momentary ? '按下再松开' : '目标'}</small><SwitchPicture id={id} value={targetValue(action, id)} /><b>{momentary ? signalName(id) : switchLabel(id, targetValue(action, id))}</b></div>
    </div>)}</div>}
    {(action.type === 'kd' || action.type === 'ua') && <SignalReading name={action.type} expected={action.value} snapshot={snapshot} camera={camera} input />}
    {action.type === 'mk' && <p className="sk-picture-caption">读回微指令后，再看 LMD 灯。</p>}
  </div>
}
