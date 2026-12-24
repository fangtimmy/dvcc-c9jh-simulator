import { useEffect, useRef, useState, type RefObject } from 'react'
import { getLab } from '../labs'
import { board, useApp } from '../store'
import { Board, Corners, type Camera } from './Board'
import { hex, modeNames } from './panel'
import { Manual } from './Paper'
import { Programmer, Scope } from './Instruments'
import './skeuo.css'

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
  const { labId, snapshot: snap, selectedStep, autoRunning } = useApp()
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

function Console({ camera, reading, open }: { camera: RefObject<Camera | null>; reading: string; open: (tool: Tool) => void }) {
  const { pulse, resetSystem, autoRunning } = useApp()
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
}

function ToolWindow({ tool, close }: { tool: Tool; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog className={'sk-window sk-window-' + tool} ref={ref} aria-label={tools[tool][0]} onCancel={close}
      onClick={event => { if (event.target === ref.current) close() }}>
      <div className={'sk-sheet ' + (tool === 'manual' ? 'sk-paper' : 'sk-instrument')}>
        <button className="sk-close" aria-label="关闭" title="关闭 · Esc" onClick={close}>×</button>
        {tool === 'manual' && <Manual />}
        {tool === 'scope' && <Scope />}
        {tool === 'programmer' && <Programmer />}
      </div>
    </dialog>
  )
}

export function SkeuoApp() {
  const [tool, setTool] = useState<Tool | null>(null)
  const [reading, indicate] = useState('')
  const camera = useRef<Camera>(null)
  const { initApp, autoRunning, speedMs, toast, dismissToast } = useApp()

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
    if (!toast) return
    const timer = window.setTimeout(dismissToast, 3200)
    return () => window.clearTimeout(timer)
  }, [toast, dismissToast])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.isComposing) return
      if ((event.target as HTMLElement)?.closest('input,textarea,select,[contenteditable=true]')) return
      const key = event.key.toUpperCase()
      const state = useApp.getState()
      if (key === ' ') {
        event.preventDefault()
        state.pulse()
      } else if (key === 'R') toggleRun()
      else if (key === 'E') setTool(null)
      else if (key === '0') camera.current?.fit()
      else if (key === '+' || key === '=') camera.current?.zoom(1.3)
      else if (key === '-') camera.current?.zoom(0.77)
      else if (/^[1-9]$/.test(key)) state.selectLab('lab' + key)
      else {
        const match = (Object.keys(tools) as Tool[]).find(item => tools[item][1] === key)
        if (match) setTool(current => current === match ? null : match)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <main className="sk-desk">
      <Board camera={camera} indicate={indicate} />
      <Console camera={camera} reading={reading} open={setTool} />
      {tool && <ToolWindow tool={tool} close={() => setTool(null)} />}
      {!tool && toast && toast.tone !== 'info' && <button className="sk-notice" role="status" onClick={dismissToast}>{toast.text}</button>}
    </main>
  )
}
