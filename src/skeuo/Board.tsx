import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from 'react'
import { useApp } from '../store'
import { actionControls } from '../learning'
import { Parts, SwitchBody, SevenSegment } from './Parts'
import { actuate, hex, ledLevel, signalName, switchLabel, switchValue, type PanelMap, type Point, type Rect } from './panel'

const boardImage = 'skeuo/vector-panel.svg'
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
  const boardRef = useRef<HTMLImageElement>(null)
  const previewRef = useRef<HTMLCanvasElement>(null)
  const { width, height } = map.image
  useEffect(() => {
    let cancelled = false
    const image = boardRef.current
    const canvas = previewRef.current
    if (!image || !canvas) return
    image.decode()
      .then(() => createImageBitmap(image, { resizeWidth: width * 2, resizeHeight: height * 2 }))
      .then(bitmap => {
        if (cancelled) { bitmap.close(); return }
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
        bitmap.close()
        canvas.parentElement!.dataset.preview = 'true'
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [width, height])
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
      <img ref={boardRef} className="sk-board" src={boardImage} alt="DVCC-2012 计算机组成与系统结构实验箱" draggable={false} onError={event => { event.currentTarget.hidden = true }} />
      <canvas ref={previewRef} className="sk-board-preview" aria-hidden="true" />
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
}

const distance = (first: Point, second: Point) => Math.hypot(first[0] - second[0], first[1] - second[1])

function availableArea(view: HTMLElement, frame: HTMLElement) {
  const { width, height, left, top } = view.getBoundingClientRect()
  const manual = view.parentElement?.querySelector('.sk-window-manual:not(.sk-minimized)')?.getBoundingClientRect()
  let x = 0
  let y = 0
  if (manual) {
    const gap = 16
    if (width >= height || manual.width < width / 2) {
      const right = manual.right - left + gap
      const before = manual.left - left - gap
      x = width - right >= before ? right / 2 : (before - width) / 2
    } else {
      const bottom = manual.bottom - top + gap
      const above = manual.top - top - gap
      y = height - bottom >= above ? bottom / 2 : (above - height) / 2
    }
  }
  const availableWidth = width - 2 * Math.abs(x)
  const availableHeight = height - 2 * Math.abs(y)
  if (availableWidth < width * .25 || availableHeight < height * .25) {
    return { x: 0, y: 0, width, height, scale: 1 }
  }
  return {
    x, y, width: availableWidth, height: availableHeight,
    scale: Math.min(1, availableWidth / frame.offsetWidth, availableHeight / frame.offsetHeight),
  }
}

function useCamera(ref: Ref<Camera>) {
  const viewport = useRef<HTMLDivElement>(null)
  const cabinet = useRef<HTMLDivElement>(null)
  const pose = useRef({ scale: 1, left: 0, top: 0 })
  const pointers = useRef(new Map<number, Point>())
  const moved = useRef(false)
  const pendingFrame = useRef(0)
  const interactingTimer = useRef(0)
  const located = useRef<number | undefined>(undefined)
  const atOverview = useRef(true)

  function paint() {
    const frame = cabinet.current
    const view = viewport.current
    if (!frame || !view) return
    const { scale, left, top } = pose.current
    frame.style.transform = 'translate(' + left + 'px,' + top + 'px) scale(' + scale + ')'
    const zoomed = String(!atOverview.current && (scale !== 1 || left !== 0 || top !== 0))
    if (view.dataset.zoomed !== zoomed) view.dataset.zoomed = zoomed
  }

  function flush() {
    if (pendingFrame.current) {
      cancelAnimationFrame(pendingFrame.current)
      pendingFrame.current = 0
    }
    paint()
  }

  function markInteracting() {
    const view = viewport.current
    if (!view) return
    view.dataset.interacting = 'true'
    window.clearTimeout(interactingTimer.current)
    interactingTimer.current = window.setTimeout(() => {
      if (viewport.current) delete viewport.current.dataset.interacting
    }, 160)
  }

  function move(scale: number, left: number, top: number) {
    atOverview.current = false
    pose.current = { scale, left, top }
    if (!pendingFrame.current) pendingFrame.current = requestAnimationFrame(() => {
      pendingFrame.current = 0
      paint()
    })
  }

  function zoom(factor: number, clientX?: number, clientY?: number) {
    markInteracting()
    const { scale, left, top } = pose.current
    const next = Math.max(0.35, Math.min(7, scale * factor))
    const bounds = viewport.current!.getBoundingClientRect()
    const focusX = clientX === undefined ? 0 : clientX - bounds.left - bounds.width / 2
    const focusY = clientY === undefined ? 0 : clientY - bounds.top - bounds.height / 2
    move(next, focusX + (left - focusX) * next / scale, focusY + (top - focusY) * next / scale)
  }

  function fit() {
    const view = viewport.current
    const frame = cabinet.current
    if (!frame || !view) return
    const area = availableArea(view, frame)
    move(area.scale, area.x, area.y)
    atOverview.current = true
    view.dataset.zoomed = 'false'
  }

  function locate(targetIds: string[]) {
    const frame = cabinet.current!
    flush()
    const ids = new Set(targetIds)
    const controls = Array.from(frame.querySelectorAll<HTMLElement>('[data-control],[data-led],[data-reading]'))
      .filter(element => ids.has(element.dataset.control ?? element.dataset.led ?? element.dataset.reading!))
    if (!controls.length) return
    const area = availableArea(viewport.current!, frame)
    const bounds = frame.getBoundingClientRect()
    const rects = controls.map(control => control.getBoundingClientRect())
    const left = Math.min(...rects.map(rect => rect.left))
    const right = Math.max(...rects.map(rect => rect.right))
    const top = Math.min(...rects.map(rect => rect.top))
    const bottom = Math.max(...rects.map(rect => rect.bottom))
    const current = pose.current.scale
    const scale = Math.min(area.scale * 1.35, 1,
      area.width * current / (right - left), area.height * current / (bottom - top))
    // Keep the surrounding circuitry visible when locating an edge control.
    function offset(center: number, target: number, size: number, available: number) {
      const limit = Math.max(0, (size * scale / current - available) / 2)
      return Math.max(-limit, Math.min(limit, (center - target) * scale / current))
    }
    const x = offset(bounds.left + bounds.width / 2, (left + right) / 2, bounds.width, area.width)
    const y = offset(bounds.top + bounds.height / 2, (top + bottom) / 2, bounds.height, area.height)
    move(scale, area.x + x, area.y + y)
    window.clearTimeout(located.current)
    frame.querySelectorAll('[data-located]').forEach(element => element.removeAttribute('data-located'))
    controls.forEach(element => { element.dataset.located = 'true' })
    located.current = window.setTimeout(() => controls.forEach(element => element.removeAttribute('data-located')), 3000)
  }

  useImperativeHandle(ref, () => ({ fit, zoom, locate }))

  useEffect(() => {
    const view = viewport.current!
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1)
      zoom(Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0022)), event.clientX, event.clientY)
    }
    view.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      view.removeEventListener('wheel', onWheel)
      window.clearTimeout(located.current)
      window.clearTimeout(interactingTimer.current)
      if (pendingFrame.current) cancelAnimationFrame(pendingFrame.current)
    }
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
      markInteracting()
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
        if (!atOverview.current) fit()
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
    fetch('skeuo/map.json', { signal: request.signal })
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
