import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from 'react'
import { useApp } from '../store'
import { actionControls } from '../learning'
import { Parts, SwitchBody, SevenSegment } from './Parts'
import { actuate, hex, ledLevel, signalName, switchLabel, switchValue, type PanelMap, type Point, type Rect } from './panel'

const boardImage = import.meta.env.BASE_URL + 'skeuo/vector-panel.svg'
const percent = (part: number, total: number) => (part / total) * 100 + '%'

const PanelControl = memo(function PanelControl({ id, style, indicate, highlighted }: { id: string; style: CSSProperties; indicate: (value: string) => void; highlighted: boolean }) {
  const value = useApp(state => switchValue(id, state.snapshot))
  const kind = id.split(':')[0]
  const momentary = kind === 'pulse' || kind === 'reset'
  const label = switchLabel(id, value)
  return <button data-control={id} data-value={value} data-guided={highlighted || undefined} className={'sk-switch sk-' + kind}
    aria-label={label} aria-pressed={momentary || kind === 'prog' ? undefined : Boolean(value)} title={label}
    onPointerEnter={() => indicate(label)} onPointerLeave={() => indicate('')}
    onClick={() => { actuate(id); indicate(switchLabel(id, switchValue(id, useApp.getState().snapshot))) }} style={style}><SwitchBody id={id} /></button>
})

const PanelLed = memo(function PanelLed({ id, color, style, indicate }: { id: string; color: string; style: CSSProperties; indicate: (value: string) => void }) {
  const level = useApp(state => ledLevel(id, state.snapshot))
  const label = signalName(id) + ' = ' + ['0', '1', 'Z', 'X'][level]
  return <span data-led={id} data-level={level} title={label} className={'sk-led sk-' + color} style={style} onPointerEnter={() => indicate(label)} onPointerLeave={() => indicate('')} />
})

function Output({ map }: { map: PanelMap }) {
  const out = useApp(state => state.snapshot.outLatch)
  return <svg className="sk-output" viewBox={'0 0 ' + map.image.width + ' ' + map.image.height} role="img" aria-label={'数据输出 ' + hex(out) + 'H'}>
    <SevenSegment rect={map.digits.hi.rect} value={out >>> 4} /><SevenSegment rect={map.digits.lo.rect} value={out & 15} />
  </svg>
}

const Panel = memo(function Panel({ map, indicate, guided }: { map: PanelMap; indicate: (value: string) => void; guided: boolean }) {
  const action = useApp(state => state.guideIndex === state.guideHistory.length ? state.pages[state.guideIndex]?.action : undefined)
  const highlighted = new Set(guided && action ? actionControls(action) : [])
  const { width, height } = map.image
  const positions = useMemo(() => {
    const position = ([left, top, span, rise]: Rect): CSSProperties => ({
      left: percent(left, width), top: percent(top, height), width: percent(span, width), height: percent(rise, height),
    })
    const [left, top, , rise] = map.digits.hi.rect
    const [right, , span] = map.digits.lo.rect
    return {
      output: position([left, top, right + span - left, rise]),
      controls: map.switches.map(item => position(item.rect)),
      leds: map.leds.map(({ center: [left, top], radius }) => position([left - radius, top - radius, 2 * radius, 2 * radius])),
    }
  }, [map, width, height])
  return (
    <div className="sk-panel" style={{ aspectRatio: width / height }} onPointerLeave={() => indicate('')}>
      <Parts />
      <img src={boardImage} alt="DVCC-2012 计算机组成与系统结构实验箱" draggable={false} onError={event => { event.currentTarget.hidden = true }} />
      {map.switches.map(({ id }, index) => <PanelControl key={id} id={id} style={positions.controls[index]} indicate={indicate} highlighted={highlighted.has(id)} />)}
      {map.leds.map(({ id, color }, index) => <PanelLed key={id} id={id} color={color} style={positions.leds[index]} indicate={indicate} />)}
      <Output map={map} />
      <span data-reading="output" className="sk-output-location" style={positions.output} />
    </div>
  )
})

export interface Camera {
  fit(): void
  zoom(factor: number): void
  locate(ids: string[]): void
  avoid(): void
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
    pose.current = { scale, left, top }
    frame.style.transform = 'translate(' + left + 'px,' + top + 'px) scale(' + scale + ')'
    view.dataset.zoomed = String(scale !== 1 || left !== 0 || top !== 0)
  }

  function zoom(factor: number, clientX?: number, clientY?: number) {
    const { scale, left, top } = pose.current
    const next = Math.max(0.35, Math.min(7, scale * factor))
    const bounds = viewport.current!.getBoundingClientRect()
    const focusX = clientX === undefined ? 0 : clientX - bounds.left - bounds.width / 2
    const focusY = clientY === undefined ? 0 : clientY - bounds.top - bounds.height / 2
    move(next, focusX + (left - focusX) * next / scale, focusY + (top - focusY) * next / scale)
  }

  const located = useRef<number | undefined>(undefined)
  function safeArea(view: HTMLElement) {
    const bounds = view.getBoundingClientRect()
    let left = 0, top = 0, right = bounds.width, bottom = bounds.height
    const windows = Array.from(document.querySelectorAll<HTMLElement>('.sk-window:not(.sk-minimized)'))
    for (const window of windows) {
      const rect = window.getBoundingClientRect()
      if (rect.right <= bounds.left || rect.left >= bounds.right || rect.bottom <= bounds.top || rect.top >= bounds.bottom) continue
      const centerX = (rect.left + rect.right) / 2
      const centerY = (rect.top + rect.bottom) / 2
      if (centerX <= bounds.left + bounds.width / 2) left = Math.max(left, Math.min(bounds.width * .48, rect.right - bounds.left + 12))
      else right = Math.min(right, Math.max(bounds.width * .52, rect.left - bounds.left - 12))
      if (centerY <= bounds.top + bounds.height / 2) top = Math.max(top, Math.min(bounds.height * .48, rect.bottom - bounds.top + 12))
      else bottom = Math.min(bottom, Math.max(bounds.height * .52, rect.top - bounds.top - 12))
    }
    return { left, top, right, bottom }
  }
  function avoid() {
    const frame = cabinet.current
    const view = viewport.current
    if (!frame || !view) return
    const area = safeArea(view)
    const width = Math.max(120, area.right - area.left)
    const height = Math.max(120, area.bottom - area.top)
    const scale = Math.max(.35, Math.min(1, width / frame.clientWidth, height / frame.clientHeight))
    const centerX = (area.left + area.right) / 2 - view.clientWidth / 2
    const centerY = (area.top + area.bottom) / 2 - view.clientHeight / 2
    move(scale, centerX, centerY)
  }
  function elementBounds(element: HTMLElement, frame: HTMLElement) {
    let left = 0, top = 0
    let current: HTMLElement | null = element
    while (current && current !== frame) {
      left += current.offsetLeft
      top += current.offsetTop
      current = current.offsetParent as HTMLElement | null
    }
    return { left, top, right: left + element.offsetWidth, bottom: top + element.offsetHeight }
  }
  function locate(targetIds: string[]) {
      const frame = cabinet.current!
      const view = viewport.current!
      const ids = new Set(targetIds)
      const controls = Array.from(frame.querySelectorAll<HTMLElement>('[data-control],[data-led],[data-reading]')).filter(element => ids.has(element.dataset.control ?? element.dataset.led ?? element.dataset.reading!))
      if (!controls.length) return
      const bounds = controls.map(element => elementBounds(element, frame))
      const left = Math.min(...bounds.map(item => item.left))
      const top = Math.min(...bounds.map(item => item.top))
      const right = Math.max(...bounds.map(item => item.right))
      const bottom = Math.max(...bounds.map(item => item.bottom))
      const area = safeArea(view)
      const scale = Math.max(.65, Math.min(1, (area.right - area.left) / (right - left + 180), (area.bottom - area.top) / (bottom - top + 180)))
      move(scale, 0, 0)
      const viewRect = view.getBoundingClientRect()
      const targetX = viewRect.left + (area.left + area.right) / 2
      const targetY = viewRect.top + (area.top + area.bottom) / 2
      const visible = controls.reduce((result, element) => {
        const rect = element.getBoundingClientRect()
        result.left = Math.min(result.left, rect.left)
        result.top = Math.min(result.top, rect.top)
        result.right = Math.max(result.right, rect.right)
        result.bottom = Math.max(result.bottom, rect.bottom)
        return result
      }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity })
      move(scale, targetX - (visible.left + visible.right) / 2, targetY - (visible.top + visible.bottom) / 2)
      window.clearTimeout(located.current)
      frame.querySelectorAll('[data-located]').forEach(element => element.removeAttribute('data-located'))
      controls.forEach(element => { element.dataset.located = 'true' })
      located.current = window.setTimeout(() => controls.forEach(element => element.removeAttribute('data-located')), 3000)
  }

  useImperativeHandle(ref, () => ({
    fit: () => move(1, 0, 0), zoom, locate, avoid,
  }))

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
    return () => { resize.disconnect(); view.removeEventListener('wheel', onWheel); window.clearTimeout(located.current) }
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
        const { scale, left, top } = pose.current
        if (scale !== 1 || left !== 0 || top !== 0) move(1, 0, 0)
        else zoom(2.4, event.clientX, event.clientY)
      },
    },
  }
}

export function Corners() {
  return <>{['tl', 'tr', 'bl', 'br'].map(side => <i aria-hidden="true" key={side} className={'sk-screw sk-' + side} />)}</>
}

export const Board = memo(function Board({ camera, indicate, guided = false }: { camera: Ref<Camera>; indicate: (value: string) => void; guided?: boolean }) {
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
    <div className="sk-viewport" role="region" aria-label="实验箱画布" {...events}>
      <div className="sk-cabinet" ref={cabinet}>
        <Corners />
        {map ? <Panel map={map} indicate={indicate} guided={guided} /> : <div className="sk-panel sk-missing">{failed ? '面板标定加载失败，请刷新重试。' : 'DVCC-2012'}</div>}
      </div>
    </div>
  )
})
