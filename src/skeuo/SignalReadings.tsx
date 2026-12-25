import type { RefObject } from 'react'
import { READINGS, type ReadingDefinition } from '../observations'
import type { BoardSnapshot } from '../sim/board'
import type { Camera } from './Board'
import { ledLevel, signalName, hex } from './panel'
import { PanelLocation } from './PanelLocation'
import { SevenSegment } from './Parts'
import map from '../../public/skeuo/map.json'

const colors = new Map(map.leds.map(item => [item.id, item.color]))

function SignalLights({ ids, expected, snapshot }: { ids: string[]; expected: number; snapshot: BoardSnapshot }) {
  const groups = Array.from({ length: Math.ceil(ids.length / 8) }, (_, index) => ids.slice(index * 8, index * 8 + 8))
  return <div className="sk-signal-lights" aria-label="预期与实际灯态">{groups.map((group, index) => <div key={index} style={{ gridTemplateColumns: '32px repeat(' + group.length + ', minmax(0, 1fr))' }}>
    <div className="sk-lamp-labels"><span />{group.map(id => <small key={id}>{signalName(id)}</small>)}</div>
    {[true, false].map(target => <div className="sk-lamp-row" key={String(target)}><small>{target ? '预期' : '实际'}</small>{group.map((id, bit) => {
      const level = target ? (expected >>> (ids.length - index * 8 - bit - 1)) & 1 : ledLevel(id, snapshot)
      const color = colors.get(id)
      return <span key={id} aria-label={signalName(id) + (target ? '预期' : '实际') + ['灭', '亮', '高阻', '未知'][level]}><i className={'sk-led sk-reading-led sk-' + color} data-level={level} /><b>{['0','1','Z','X'][level]}</b></span>
    })}</div>)}
  </div>)}<p>亮 1　灭 0</p></div>
}

function Digits({ value }: { value: number }) {
  return <svg className="sk-reading-digits" viewBox="0 0 144 100" role="img" aria-label={'数码管显示 ' + hex(value)}><SevenSegment rect={[0, 2, 64, 94]} value={value >>> 4} /><SevenSegment rect={[76, 2, 64, 94]} value={value & 15} /></svg>
}

function formatValue(value: number, definition: ReadingDefinition) {
  if (definition.bits === 0 || definition.bits === 1) return String(value)
  return hex(value, Math.ceil((definition.bits ?? 8) / 4)) + 'H'
}

interface ReadingProps {
  name: string
  expected: number
  snapshot: BoardSnapshot
  camera: RefObject<Camera | null>
  input?: boolean
}

export function SignalReading({ name, expected, snapshot, camera, input }: ReadingProps) {
  const definition = READINGS[name]
  const current = definition.read(snapshot)
  const ids = definition.leds ?? (definition.digits ? ['output'] : [])
  const known = !definition.leds?.some(id => ledLevel(id, snapshot) > 1)
  const matches = known && current === expected
  const format = (value: number) => name === 'ext.dac.voltage' ? value.toFixed(2) + ' V' : formatValue(value, definition)
  if (input && definition.leds) return <section className="sk-input-lights" aria-label={definition.label + '灯态'}>
    <p>{definition.where} <button className="sk-find-controls" onClick={() => camera.current?.locate(ids)}>定位灯排 ↗</button></p>
    <SignalLights ids={definition.leds} expected={expected} snapshot={snapshot} />
  </section>
  return <section className="sk-signal-reading" aria-label={definition.label + '核对'}>
    <div className="sk-reading-title"><h4>{definition.label}</h4><span data-matches={matches}>{matches ? '✓ 已一致' : '待核对'}</span></div>
    {ids.length > 0 && <PanelLocation ids={ids} label={definition.where ?? definition.label} camera={camera} />}
    {!ids.length && definition.where && <p className="sk-reading-where">{definition.where}</p>}
    <div className="sk-value-pair"><span>预期 <b>{format(expected)}</b></span><span>实际 <b>{known ? format(current) : 'X / Z'}</b></span></div>
    {definition.leds && <SignalLights ids={definition.leds} expected={expected} snapshot={snapshot} />}
    {definition.digits && <div className="sk-digit-pair"><div><small>预期数码管</small><Digits value={expected} /></div><div><small>实际数码管</small><Digits value={current} /></div></div>}

  </section>
}
