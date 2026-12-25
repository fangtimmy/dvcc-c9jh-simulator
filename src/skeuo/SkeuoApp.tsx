import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { getLab } from '../labs'
import { board, useApp } from '../store'
import { Board, Corners, type Camera } from './Board'
import { hex, modeNames } from './panel'
import './skeuo.css'
import './floating.css'

const Manual = lazy(() => import('./Paper').then(module => ({ default: module.Manual })))
const Scope = lazy(() => import('./Instruments').then(module => ({ default: module.Scope })))
const Programmer = lazy(() => import('./Instruments').then(module => ({ default: module.Programmer })))

const tools = {
  manual: ['指导书', 'H'],
  scope: ['示波器', 'C'],
  programmer: ['微程序', 'M'],
}
type Tool = keyof typeof tools

function toggleRun() {
  const state = useApp.getState()
  if (state.autoRunning) {
    state.stopContinuous()
    state.setRunMode('single')
  } else if (state.snapshot.selMicro) {
    state.startContinuous()
  } else {
    state.showToast('连续运行需将 JA6 拨至微控，或选择实验六至九。', 'warn')
  }
}

function Display({ reading }: { reading: string }) {
  const labId = useApp(state => state.labId)
  const snap = useApp(state => state.snapshot)
  const selectedStep = useApp(state => state.selectedStep)
  const autoRunning = useApp(state => state.autoRunning)
  const lab = getLab(labId)
  const bus = (byte: typeof snap.busLow) => byte.unknown ? 'XX' : hex(byte.value)
  const status = autoRunning ? '连续' : snap.runControl === 'stop' ? '停止' : snap.progMode === 'run' ? '单步' : modeNames[snap.progMode]
  const registers = snap.selMicro && snap.microMode === 'dvcc'
    ? 'R0 ' + hex(snap.r0) + ' R1 ' + hex(snap.r1) + ' R2 ' + hex(snap.r2)
    : 'DR1 ' + hex(snap.dr1) + '　DR2 ' + hex(snap.dr2)
  return (
    <div className="sk-lcd-rim">
      <div className="sk-lcd">
        <div>{lab.num ? '实验 ' + lab.num + '　' : ''}{lab.short}</div>
        <div><span>{snap.selMicro ? '微控' : '手控'} · {status}</span><span>{lab.steps.length ? '步骤 ' + (selectedStep + 1) + '/' + lab.steps.length : '自由'}</span></div>
        <div><span>μPC {hex(snap.upc)}</span><span>BUS {bus(snap.busHigh)}{bus(snap.busLow)}</span></div>
        <div><span>OUT {hex(snap.outLatch)}</span><span>CLK {String(snap.pulseCount).padStart(4, '0')}</span></div>
        <div className="sk-monitor-line">{snap.drivers.conflict ? '总线冲突' : reading || registers}</div>
      </div>
    </div>
  )
}

function RateDial() {
  const interval = useApp(state => state.speedMs)
  const setIntervalMs = useApp(state => state.setSpeedMs)
  const angle = 135 - (interval - 60) / 1940 * 270
  return (
    <label className="sk-dial" title={'脉冲间隔 ' + interval + ' ms'}>
      <span className="sk-knob" style={{ transform: 'rotate(' + angle + 'deg)' }} />
      <input type="range" min={60} max={2000} step={20} aria-label="连续脉冲速度" value={2060 - interval}
        aria-valuetext={interval + ' ms'} onChange={event => setIntervalMs(2060 - Number(event.target.value))} />
      <span>{(1000 / interval).toFixed(1)} Hz</span>
    </label>
  )
}

const Console = memo(function Console({ camera, reading, open }: { camera: RefObject<Camera | null>; reading: string; open: (tool: Tool) => void }) {
  const pulse = useApp(state => state.pulse)
  const resetSystem = useApp(state => state.resetSystem)
  const autoRunning = useApp(state => state.autoRunning)
  return (
    <aside className="sk-console" aria-label="控制台">
      <Corners />
      <div className="sk-badge"><b>DVCC-2012</b><span>计算机组成原理实验箱</span></div>
      <Display reading={reading} />
      <div className="sk-presses">
        <button className="sk-press" onClick={pulse} title="手动脉冲 · Space"><i />单脉冲</button>
        <button className="sk-press sk-stop" onClick={resetSystem} title="总清寄存器"><i />复位</button>
      </div>
      <div className="sk-run-controls">
        <button className="sk-rocker" role="switch" aria-checked={autoRunning} aria-label="连续运行" title="连续运行或停止 · R" onClick={toggleRun}>
          <i /><span>{autoRunning ? '连续' : '单步'}</span>
        </button>
        <RateDial />
      </div>
      <div className="sk-bank">
        {(Object.keys(tools) as Tool[]).map(tool => (
          <button key={tool} className="sk-key" title={tools[tool].join(' · ')} onClick={() => open(tool)}>{tools[tool][0]}</button>
        ))}
      </div>
      <div className="sk-zoom">
        <button className="sk-key" aria-label="缩小" onClick={() => camera.current?.zoom(0.75)}>−</button>
        <button className="sk-key" title="还原视图 · 双击面板" onClick={() => camera.current?.fit()}>全景</button>
        <button className="sk-key" aria-label="放大" onClick={() => camera.current?.zoom(1.35)}>+</button>
      </div>
    </aside>
  )
})

const ToolWindow = memo(function ToolWindow({ tool, close, camera, order, front, layout }: { tool: Tool; close: (tool: Tool) => void; camera: RefObject<Camera | null>; order: number; front: (tool: Tool) => void; layout: () => void }) {
  const ref = useRef<HTMLElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const [minimized, setMinimized] = useState(false)
  const position = useRef({ left: tool === 'manual' ? 22 : tool === 'scope' ? 430 : 470, top: tool === 'manual' ? 16 : tool === 'scope' ? 48 : 86 })
  useEffect(() => {
    const constrain = () => {
      const element = ref.current!
      const left = Math.max(8, Math.min(position.current.left, window.innerWidth - element.offsetWidth - 8))
      const top = Math.max(8, Math.min(position.current.top, window.innerHeight - element.offsetHeight - 8))
      position.current = { left, top }
      element.style.left = left + 'px'
      element.style.top = top + 'px'
    }
    constrain()
    const observer = new ResizeObserver(layout)
    observer.observe(ref.current!)
    window.addEventListener('resize', constrain)
    return () => { window.removeEventListener('resize', constrain); observer.disconnect() }
  }, [layout])
  return <section ref={ref} role="dialog" aria-modal={false} aria-label={tools[tool][0]}
    className={'sk-window sk-floating sk-window-' + tool + (minimized ? ' sk-minimized' : '')}
    style={{ zIndex: 10 + order, left: position.current.left, top: position.current.top }} onPointerDown={() => front(tool)}>
    <div className="sk-window-bar"
      onPointerDown={event => {
        if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return
        const bounds = ref.current!.getBoundingClientRect()
        drag.current = { x: event.clientX, y: event.clientY, left: bounds.left, top: bounds.top }
        event.currentTarget.setPointerCapture(event.pointerId)
        event.preventDefault()
      }}
      onPointerMove={event => {
        if (!drag.current) return
        const element = ref.current!
        const left = Math.max(8, Math.min(drag.current.left + event.clientX - drag.current.x, window.innerWidth - element.offsetWidth - 8))
        const top = Math.max(8, Math.min(drag.current.top + event.clientY - drag.current.y, window.innerHeight - 42))
        position.current = { left, top }
        element.style.left = left + 'px'
        element.style.top = top + 'px'
      }} onLostPointerCapture={() => { drag.current = null; layout() }}>
      <span>{tools[tool][0]}</span><small>拖动标题栏 · 右下角调整大小</small>
      <button aria-label={minimized ? '展开' + tools[tool][0] : '收起' + tools[tool][0]} onClick={() => setMinimized(value => !value)}>{minimized ? '□' : '−'}</button>
      <button aria-label={'关闭' + tools[tool][0]} title="关闭 · Esc" onClick={() => close(tool)}>×</button>
    </div>
    <div className={'sk-sheet ' + (tool === 'manual' ? 'sk-paper' : 'sk-instrument')} hidden={minimized}>
      <Suspense fallback={<div className="sk-tool-loading">正在打开…</div>}>
        {tool === 'manual' && <Manual camera={camera} />}
        {tool === 'scope' && <Scope />}
        {tool === 'programmer' && <Programmer />}
      </Suspense>
    </div>
  </section>
})

function Notice() {
  const toast = useApp(state => state.toast)
  const dismissToast = useApp(state => state.dismissToast)
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(dismissToast, 5000)
    return () => window.clearTimeout(timer)
  }, [toast, dismissToast])
  return toast && toast.tone !== 'info' ? <button className="sk-notice" role="status" onClick={dismissToast}>{toast.text}</button> : null
}

function ToolLauncher({ open }: { open: (tool: Tool) => void }) {
  return <nav className="sk-tool-launcher" aria-label="浮动工具">
    {(Object.keys(tools) as Tool[]).map(tool => <button key={tool} onClick={() => open(tool)}>{tools[tool][0]}</button>)}
  </nav>
}

export function SkeuoApp() {
  const [windows, setWindows] = useState<Tool[]>([])
  const [reading, indicate] = useState('')
  const camera = useRef<Camera>(null)
  const initApp = useApp(state => state.initApp)
  const autoRunning = useApp(state => state.autoRunning)
  const speedMs = useApp(state => state.speedMs)
  const open = useCallback((tool: Tool) => setWindows(current => current.at(-1) === tool ? current : [...current.filter(item => item !== tool), tool]), [])
  const close = useCallback((tool: Tool) => setWindows(current => current.filter(item => item !== tool)), [])
  const layout = useCallback(() => window.requestAnimationFrame(() => camera.current?.avoid()), [])
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => camera.current?.avoid())
    return () => window.cancelAnimationFrame(frame)
  }, [windows])

  useEffect(() => {
    board.sim.watch(Array.from({ length: 8 }, (_, bit) => 'BUS' + bit))
    initApp()
  }, [initApp])

  useEffect(() => {
    if (!autoRunning) return
    const timer = window.setInterval(() => {
      const state = useApp.getState()
      if (state.autoRunning) state.pulse()
    }, speedMs)
    return () => window.clearInterval(timer)
  }, [autoRunning, speedMs])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.isComposing) return
      if ((event.target as HTMLElement)?.closest('input,textarea,select,[contenteditable=true]')) return
      if ((event.target as HTMLElement)?.closest('button') && (event.key === ' ' || event.key === 'Enter')) return
      const key = event.key.toUpperCase()
      const state = useApp.getState()
      if (key === ' ') {
        event.preventDefault()
        state.pulse()
      } else if (key === 'R') toggleRun()
      else if (key === 'E' || key === 'ESCAPE') setWindows(current => current.slice(0, -1))
      else if (key === '0') camera.current?.fit()
      else if (key === '+' || key === '=') camera.current?.zoom(1.3)
      else if (key === '-') camera.current?.zoom(0.77)
      else if (/^[1-9]$/.test(key)) state.selectLab('lab' + key)
      else {
        const match = (Object.keys(tools) as Tool[]).find(item => tools[item][1] === key)
        if (match) setWindows(current => current.includes(match) ? current.filter(item => item !== match) : [...current, match])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <main className="sk-desk">
      <Board camera={camera} indicate={indicate} guided={windows.includes('manual')} />
      <ToolLauncher open={open} />
      <p className="sk-canvas-help">拖动画布移动 · 滚轮缩放 · 全景还原</p>
      {windows.map((tool, order) => <ToolWindow key={tool} tool={tool} order={order} camera={camera} front={open} close={close} layout={layout} />)}
      <Notice />
    </main>
  )
}
