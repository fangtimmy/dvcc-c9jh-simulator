import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { board, useApp } from '../store'
import { Board, type Camera } from './Board'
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

const ToolWindow = memo(function ToolWindow({ tool, close, camera, order, front }: { tool: Tool; close: (tool: Tool) => void; camera: RefObject<Camera | null>; order: number; front: (tool: Tool) => void }) {
  const ref = useRef<HTMLElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const [minimized, setMinimized] = useState(false)
  const position = useRef({ left: 14, top: 12 })
  useLayoutEffect(() => {
    const constrain = () => {
      const element = ref.current!
      const left = Math.max(8, Math.min(position.current.left, window.innerWidth - element.offsetWidth - 8))
      const top = Math.max(8, Math.min(position.current.top, window.innerHeight - element.offsetHeight - 8))
      position.current = { left, top }
      element.style.left = left + 'px'
      element.style.top = top + 'px'
    }
    const element = ref.current!
    if (tool !== 'manual') {
      const book = element.parentElement?.querySelector('.sk-window-manual')
      const edge = book?.getBoundingClientRect().right ?? 0
      position.current.left = edge + element.offsetWidth + 28 < window.innerWidth ? edge + 14 : 14
      if (tool === 'programmer') {
        position.current.left += 26
        position.current.top += 36
      }
    }
    constrain()
    const observer = new ResizeObserver(constrain)
    observer.observe(element)
    window.addEventListener('resize', constrain)
    return () => { window.removeEventListener('resize', constrain); observer.disconnect() }
  }, [tool])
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
      }} onLostPointerCapture={() => { drag.current = null }}>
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

function ToolLauncher({ open, camera }: { open: (tool: Tool) => void; camera: RefObject<Camera | null> }) {
  return <nav className="sk-tool-launcher" aria-label="浮动工具">
    <button onClick={() => camera.current?.fit()} title="还原视图 · 0">全景</button>
    {(Object.keys(tools) as Tool[]).map(tool => <button key={tool} title={tools[tool].join(' · ')} onClick={() => open(tool)}>{tools[tool][0]}</button>)}
  </nav>
}

export function SkeuoApp() {
  const [windows, setWindows] = useState<Tool[]>([])
  const [reading, indicate] = useState('')
  const camera = useRef<Camera>(null)
  const manualOpened = useRef(false)
  const showingManual = windows.includes('manual')
  useLayoutEffect(() => {
    if (!showingManual || manualOpened.current) return
    manualOpened.current = true
    camera.current?.fit()
  }, [showingManual])

  const initApp = useApp(state => state.initApp)
  const autoRunning = useApp(state => state.autoRunning)
  const speedMs = useApp(state => state.speedMs)
  const open = useCallback((tool: Tool) => setWindows(current => current.at(-1) === tool ? current : [...current.filter(item => item !== tool), tool]), [])
  const close = useCallback((tool: Tool) => setWindows(current => current.filter(item => item !== tool)), [])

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
      <Board camera={camera} indicate={indicate} guided={showingManual} />
      <ToolLauncher open={open} camera={camera} />
      <p className="sk-canvas-help">{reading || '拖动平移 · 滚轮缩放'}</p>
      {windows.map((tool, order) => <ToolWindow key={tool} tool={tool} order={order} camera={camera} front={open} close={close} />)}
      <Notice />
    </main>
  )
}
