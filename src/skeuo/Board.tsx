import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from 'react'
import { useApp } from '../store'
import { Parts, SwitchBody, SevenSegment } from './Parts'
import { actuate, hex, ledLevel, signalName, switchLabel, switchValue, type PanelMap, type Point, type Rect } from './panel'

const boardImage = import.meta.env.BASE_URL + 'skeuo/vector-panel.svg'
const percent = (part: number, total: number) => (part / total) * 100 + '%'

function Panel({ map, indicate }: { map: PanelMap; indicate: (value: string) => void }) {
  const snap = useApp(state => state.snapshot)
  const { width, height } = map.image
  const position = ([left, top, span, rise]: Rect): CSSProperties => ({
    left: percent(left, width), top: percent(top, height), width: percent(span, width), height: percent(rise, height),
  })
  return (
    <div className="sk-panel" style={{ aspectRatio: width / height }} onPointerLeave={() => indicate('')}>
      <Parts />
      <img src={boardImage} alt="DVCC-2012 计算机组成与系统结构实验箱" draggable={false} onError={event => { event.currentTarget.hidden = true }} />
      {map.switches.map(({ id, rect }) => {
        const value = switchValue(id, snap)
        const kind = id.split(':')[0]
        const momentary = kind === 'pulse' || kind === 'reset'
        const label = switchLabel(id, value)
        return (
          <button key={id} data-control={id} data-value={value} className={'sk-switch sk-' + kind}
            aria-label={label} aria-pressed={momentary || kind === 'prog' ? undefined : Boolean(value)} title={label}
            onPointerEnter={() => indicate(label)} onPointerLeave={() => indicate('')}
            onClick={() => { actuate(id); indicate(switchLabel(id, switchValue(id, useApp.getState().snapshot))) }}
            style={position(rect)}>
            <SwitchBody id={id} />
          </button>
        )
      })}
      {map.leds.map(({ id, center: [left, top], radius, color }) => {
        const level = ledLevel(id, snap)
        const label = signalName(id) + ' = ' + ['0', '1', 'Z', 'X'][level]
        return (
          <span key={id} data-led={id} data-level={level} title={label}
            onPointerEnter={() => indicate(label)} onPointerLeave={() => indicate('')}
            className={'sk-led sk-' + color} style={position([left - radius, top - radius, 2 * radius, 2 * radius])} />
        )
      })}
      <svg className="sk-output" viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label={'数据输出 ' + hex(snap.outLatch) + 'H'}>
        <SevenSegment rect={map.digits.hi.rect} value={snap.outLatch >>> 4} />
        <SevenSegment rect={map.digits.lo.rect} value={snap.outLatch & 15} />
      </svg>
    </div>
  )
}

export interface Camera {
  fit(): void
  zoom(factor: number): void
}

const distance = (first: Point, second: Point) => Math.hypot(first[0] - second[0], first[1] - second[1])

function useCamera(ref: Ref<Camera>) {
  const viewport = useRef<HTMLDivElement>(null)
  const cabinet = useRef<HTMLDivElement>(null)
  const pose = useRef({ scale: 1, left: 0, top: 0 })
  const pointers = useRef(new Map<number, Point>())
  const moved = useRef(false)

  function move(scale: number, left: number, top: number) {
    const frame = cabinet.current!
    const view = viewport.current!
    const maxLeft = Math.max(0, (frame.offsetWidth * scale - view.clientWidth) / 2 + 16)
    const maxTop = Math.max(0, (frame.offsetHeight * scale - view.clientHeight) / 2 + 16)
    const boundedLeft = Math.min(maxLeft, Math.max(-maxLeft, left))
    const boundedTop = Math.min(maxTop, Math.max(-maxTop, top))
    pose.current = { scale, left: boundedLeft, top: boundedTop }
    frame.style.transform = 'translate(' + boundedLeft + 'px,' + boundedTop + 'px) scale(' + scale + ')'
    view.dataset.zoomed = String(scale > 1)
  }

  function zoom(factor: number, clientX?: number, clientY?: number) {
    const { scale, left, top } = pose.current
    const next = Math.max(1, Math.min(7, scale * factor))
    const bounds = viewport.current!.getBoundingClientRect()
    const focusX = clientX === undefined ? 0 : clientX - bounds.left - bounds.width / 2
    const focusY = clientY === undefined ? 0 : clientY - bounds.top - bounds.height / 2
    move(next, focusX + (left - focusX) * next / scale, focusY + (top - focusY) * next / scale)
  }

  useImperativeHandle(ref, () => ({ fit: () => move(1, 0, 0), zoom }))

  useEffect(() => {
    const view = viewport.current!
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1)
      zoom(Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0022)), event.clientX, event.clientY)
    }
    const resize = new ResizeObserver(() => zoom(1))
    resize.observe(view)
    view.addEventListener('wheel', onWheel, { passive: false })
    return () => { resize.disconnect(); view.removeEventListener('wheel', onWheel) }
  }, [])

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    if (pointers.current.size === 0) moved.current = false
    const capture = (event.target as Element).closest('button') ?? event.currentTarget
    capture.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, [event.clientX, event.clientY])
    if (pointers.current.size > 1) moved.current = true
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const last = pointers.current.get(event.pointerId)
    if (!last) return
    const point: Point = [event.clientX, event.clientY]
    if (!moved.current && distance(point, last) < 5) return
    const other = Array.from(pointers.current.values()).find(value => value !== last)
    moved.current = true
    pointers.current.set(event.pointerId, point)
    if (other) {
      zoom(distance(point, other) / Math.max(1, distance(last, other)), other[0], other[1])
    } else {
      const { scale, left, top } = pose.current
      move(scale, left + point[0] - last[0], top + point[1] - last[1])
    }
  }

  return {
    cabinet,
    events: {
      ref: viewport,
      onPointerDown: startDrag,
      onPointerMove: drag,
      onLostPointerCapture: (event: PointerEvent) => pointers.current.delete(event.pointerId),
      onClickCapture: (event: React.MouseEvent) => {
        if (moved.current && event.detail) event.stopPropagation()
      },
      onDoubleClick: (event: React.MouseEvent) => {
        if ((event.target as Element).closest('button')) return
        zoom(pose.current.scale > 1 ? 0 : 2.4, event.clientX, event.clientY)
      },
    },
  }
}

export function Corners() {
  return <>{['tl', 'tr', 'bl', 'br'].map(side => <i aria-hidden="true" key={side} className={'sk-screw sk-' + side} />)}</>
}

export function Board({ camera, indicate }: { camera: Ref<Camera>; indicate: (value: string) => void }) {
  const [map, setMap] = useState<PanelMap>()
  const [failed, setFailed] = useState(false)
  const { cabinet, events } = useCamera(camera)
  useEffect(() => {
    const request = new AbortController()
    fetch(import.meta.env.BASE_URL + 'skeuo/map.json', { signal: request.signal })
      .then(response => response.json())
      .then(setMap)
      .catch(() => { if (!request.signal.aborted) setFailed(true) })
    return () => request.abort()
  }, [])
  return (
    <div className="sk-viewport" {...events}>
      <div className="sk-cabinet" ref={cabinet}>
        <Corners />
        {map ? <Panel map={map} indicate={indicate} /> : <div className="sk-panel sk-missing">{failed ? '面板标定加载失败，请刷新重试。' : 'DVCC-2012'}</div>}
      </div>
    </div>
  )
}
