import { useEffect, useRef, type RefObject } from 'react'
import { ALL_LABS, getLab } from '../labs'
import { actionTeaching, pageReady, type GuidePage } from '../learning'
import type { BoardSnapshot } from '../sim/board'
import { useApp } from '../store'
import type { Camera } from './Board'
import { ExtensionReadings } from './ExtensionReadings'
import { GuideDiagram } from './GuideDiagram'
import { hex } from './panel'
import { STEP_OBSERVATIONS } from '../observations'
import { SignalReading } from './SignalReadings'

function RegisterReadings({ snapshot, labId }: { snapshot: BoardSnapshot; labId: string }) {
  const readings = labId === 'lab17' ? {
    PC: hex(snapshot.risc.pc), R0: hex(snapshot.risc.regs[0]), AC: hex(snapshot.risc.regs[3]),
    'RAM[0A]': hex(snapshot.risc.ram[0x0a]), 周期: snapshot.risc.cycles,
  } : {
    BUS: snapshot.busLow.unknown ? 'XX' : hex(snapshot.busLow.value),
    DR1: hex(snapshot.dr1), DR2: hex(snapshot.dr2), '299': hex(snapshot.shift),
    AR: hex(snapshot.ar), PC: hex(snapshot.pc), 'μPC': hex(snapshot.upc),
    R0: hex(snapshot.r0), OUT: hex(snapshot.outLatch), CY: snapshot.cy,
  }
  return <dl className="sk-registers" aria-label="实时实测值">{Object.entries(readings).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}

function operation(page: GuidePage) {
  const action = page.action!
  const { label, value, help } = actionTeaching(action)
  switch (action.type) {
    case 'pulse': case 'pulses': return { title: '按手动脉冲 ' + page.count + ' 次', help: '每按一次，实验箱运行一个时钟周期。' }
    case 'reset': return { title: '按一次复位按钮', help }
    case 'kd': case 'ua': case 'mk': return { title: '将 ' + action.type.toUpperCase() + ' 拨成 ' + value }
    case 'main': case 'lddr3': case 'lddr4': case 'swc': case 'swa':
      return { title: '将 ' + label + (action.value ? ' 向上拨到 1' : ' 向下拨到 0'), help }
    default: return { title: label + (page.setting ? ' 调到 ' : ' ') + value, help }
  }
}

function Instructions({ page, snapshot, camera, reviewing }: {
  page: GuidePage
  snapshot: BoardSnapshot
  camera: RefObject<Camera | null>
  reviewing: boolean
}) {
  const action = page.action!
  const instruction = operation(page)
  const run = useApp(state => state.runGuideTask)
  const setAnalog = useApp(state => state.setExtAnalog)
  const count = useApp(state => state.guideCount)
  const pulse = action.type === 'pulses' || action.type === 'pulse' || action.type === 'riscStep'
  const ready = reviewing || pageReady(page, snapshot, count)
  const unit = action.type === 'riscStep' ? '运行一周期' : '按一次'
  const button = page.setting ? '帮我设置' : pulse ? unit : '执行'
  return <section className="sk-guided-task" aria-label="当前操作">
    <h2>{instruction.title}</h2>
    {instruction.help && <p className="sk-task-purpose">{instruction.help}</p>}
    <GuideDiagram action={action} snapshot={snapshot} camera={camera} />
    {action.type === 'extAnalog' && <label className="sk-ext-slider">电位器
      <input type="range" min={0} max={255} disabled={reviewing} value={snapshot.ext.analog} onChange={event => setAnalog(Number(event.target.value))} />
      <b>{hex(snapshot.ext.analog)}H</b>
    </label>}
    {pulse && page.count > 1 && <div className="sk-pulse-count">
      <progress value={reviewing ? page.count : count} max={page.count} />{reviewing ? page.count : count} / {page.count}
    </div>}
    <div className="sk-task-buttons">
      {ready ? <span role="status">✓ {reviewing ? '已完成' : '操作完成'}</span> : <>
        <button onClick={() => run(true)}>{button}</button>
        {pulse && page.count - count > 1 && <button onClick={() => run()}>完成剩余 {page.count - count} 次</button>}
      </>}
    </div>
  </section>
}

export function Manual({ camera }: { camera: RefObject<Camera | null> }) {
  const labId = useApp(state => state.labId)
  const stepDone = useApp(state => state.stepDone)
  const finished = useApp(state => state.finished)
  const pages = useApp(state => state.pages)
  const index = useApp(state => state.guideIndex)
  const history = useApp(state => state.guideHistory)
  const count = useApp(state => state.guideCount)
  const live = useApp(state => state.snapshot)
  const selectLab = useApp(state => state.selectLab)
  const view = useApp(state => state.viewGuidePage)
  const next = useApp(state => state.nextGuidePage)
  const retry = useApp(state => state.restartGuidePage)
  const demo = useApp(state => state.runAllSteps)
  const content = useRef<HTMLElement>(null)
  const lab = getLab(labId)
  const page = pages[index]
  const reviewing = index < history.length
  const snapshot = history[index] ?? live
  const ready = reviewing || (page?.action ? pageReady(page, snapshot, count) : stepDone[page?.step])
  const last = index === pages.length - 1
  const readings = STEP_OBSERVATIONS[labId]?.[page?.step] ?? {}

  useEffect(() => { content.current?.scrollTo(0, 0) }, [labId, index])

  return <>
    <header><h1>实验指导书</h1><span>DVCC-2012</span></header>
    <div className="sk-book">
      <div className="sk-manual-toolbar">
        <label><span>实验</span><select aria-label="选择实验" value={labId} onChange={event => selectLab(event.target.value)}>
          {ALL_LABS.map(item => <option key={item.id} value={item.id}>{item.num ? item.num + '．' : ''}{item.title}{finished[item.id] ? ' ✓' : ''}</option>)}
        </select></label>
        {page && <div className="sk-page-progress">
          <select aria-label="选择实验步骤" value={index} onChange={event => view(Number(event.target.value))}>
            {pages.map((item, i) => <option key={i} value={i} disabled={i > history.length}>
              {i + 1} / {pages.length}　{item.action ? operation(item).title : '核对 · ' + lab.steps[item.step].title}
            </option>)}
          </select>
          <span>第 {index + 1} / {pages.length} 步 ▾</span>
          <progress value={index + 1} max={pages.length} />
          {reviewing && <button onClick={() => view(history.length)}>返回当前步</button>}
        </div>}
      </div>
      <article className="sk-lesson" ref={content}>
        {!page ? <><h2>{lab.title}</h2><RegisterReadings snapshot={snapshot} labId={labId} /></> :
          page.action ? <Instructions page={page} snapshot={snapshot} camera={camera} reviewing={reviewing} /> :
          <section className="sk-observation" aria-label="结果核对">
            <h2>{reviewing ? '回看当时读数' : '核对结果'}</h2>
            {labId === 'lab1' && page.step === 3 && <p>35H + 48H = 7DH。看总线灯，OUT 数码管保持原值。</p>}
            {labId === 'lab7' && page.step === 8 && <p>按「启动运行」，在示波器的「时序」页看 T1–T4 循环。</p>}
            {!ready && <p className="sk-expected">读数或开关设置有差异，请重做本组操作。</p>}
            {Object.entries(readings).map(([name, expected]) =>
              <SignalReading key={name} name={name} expected={expected} snapshot={snapshot} camera={camera} />)}
            {snapshot.busLow.unknown && <p className="sk-expected">总线含 X 或 Z，请检查数据源。</p>}
            {(snapshot.ext.chip !== 'none' || labId === 'lab17') && <details key={index}>
              <summary>更多读数</summary><ExtensionReadings snapshot={snapshot} labId={labId} />
            </details>}
          </section>}
      </article>
    </div>
    {page && <footer>
      <details className="sk-demonstrations" key={index}>
        <summary>更多</summary>
        <div>
          <button onClick={retry}>{page.action ? '重做本步' : '重做本组'}</button>
          <button onClick={() => selectLab(labId)}>重新开始</button>
          <button onClick={demo}>一键演示</button>
        </div>
      </details>
      <button onClick={() => view(index - 1)} disabled={index === 0}>上一步</button>
      {last && ready ? <span className="sk-finished">✓ 实验完成</span> :
        <button className="sk-next" onClick={next} disabled={!ready || last}>下一步 →</button>}
    </footer>}
  </>
}
