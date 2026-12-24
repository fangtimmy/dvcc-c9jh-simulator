import { ALL_LABS, getLab } from '../labs'
import type { BoardSnapshot } from '../sim/board'
import { useApp } from '../store'
import { hex } from './panel'

function RegisterReadings({ snapshot }: { snapshot: BoardSnapshot }) {
  const readings = {
    'μPC': hex(snapshot.upc), PC: hex(snapshot.pc), IR: hex(snapshot.ir),
    R0: hex(snapshot.r0), R1: hex(snapshot.r1), R2: hex(snapshot.r2),
    'LS299': hex(snapshot.shift), CY: snapshot.cy, ZI: snapshot.zi, OUT: hex(snapshot.outLatch),
  }
  return (
    <dl className="sk-registers" aria-label="模型机实测值">
      {Object.entries(readings).map(([name, value]) => (
        <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  )
}

export function Manual() {
  const { labId, stepDone, finished, selectedStep, runAllSteps, runStep, selectLab, selectStep, toast, snapshot } = useApp()
  const lab = getLab(labId)
  const step = lab.steps[selectedStep]
  return (
    <>
      <header><h1>计算机组成原理实验指导书</h1><span>DVCC-2012</span></header>
      <div className="sk-book">
        <nav className="sk-index" aria-label="实验目录">
          <h3>目　录</h3>
          {ALL_LABS.map(item => (
            <button key={item.id} aria-current={item.id === labId} onClick={() => selectLab(item.id)}>
              <span>{item.num ?? '＊'}</span><span>{item.title}</span><b>{finished[item.id] ? '✓' : ''}</b>
            </button>
          ))}
        </nav>
        <article key={labId} className="sk-lesson">
          <span className="sk-stamp">{step && stepDone.every(Boolean) ? '已完成' : lab.tag}</span>
          <h2>{lab.num && '实验 ' + lab.num + '　'}{lab.title}</h2>
          <p>{lab.goal}</p>
          {step && <div className="sk-steps" aria-label="实验步骤">
            {lab.steps.map((item, index) => (
              <button key={item.title} aria-current={selectedStep === index ? 'step' : undefined} onClick={() => selectStep(index)}>
                <span>{stepDone[index] ? '✓' : index + 1}</span><span>{item.title}</span>
              </button>
            ))}
          </div>}
          {step && <section aria-live="polite">
            <h3>第 {selectedStep + 1} 步　{step.title}</h3>
            <p>{step.detail}</p>
            {step.observe && <p className="sk-expected"><b>观察　</b>{step.observe}</p>}
          </section>}
          {snapshot.selMicro && snapshot.microMode === 'dvcc' && <RegisterReadings snapshot={snapshot} />}
          <details open={!step}>
            <summary>实验原理与接线</summary>
            {lab.theory.map(note => <p key={note}>{note}</p>)}
            {lab.notes?.map(note => <p key={note} className="sk-expected">※ {note}</p>)}
          </details>
        </article>
      </div>
      <footer>
        <output>{toast && toast.tone !== 'info' ? toast.text : 'BUS ' + (snapshot.busLow.unknown ? 'XX' : hex(snapshot.busLow.value)) + '　OUT ' + hex(snapshot.outLatch) + '　μPC ' + hex(snapshot.upc)}</output>
        {step && <>
          <button onClick={() => runStep(selectedStep)}>演示本步</button>
          <button onClick={runAllSteps}>一键演示</button>
          <button onClick={() => selectStep(selectedStep + 1)} disabled={selectedStep + 1 >= lab.steps.length}>下一步 →</button>
        </>}
      </footer>
    </>
  )
}

