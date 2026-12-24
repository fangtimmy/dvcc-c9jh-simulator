import { create } from 'zustand'
import { Board, type BoardSnapshot, type MainSwitch, type ProgMode, type RunControl, type RunMode } from './sim/board'
import { ALL_LABS, getLab, LABS, type Lab, type LabAction } from './labs'
import { MICRO_COMMENTS, microToHex, decodeMicro, defaultRom, MICRO_ROM_SIZE } from './sim/microcode'

export const board = new Board()

export type View = 'bench' | 'microcode' | 'circuit' | 'reference'
export type Modal = null | 'labs' | 'help' | 'memory'

export interface TraceEntry {
  id: number
  cycle: number
  kind: 'micro' | 'manual' | 'system'
  addr: number | null
  mir: number | null
  bus: number
  busHigh: number
  text: string
  detail?: string
  conflict: boolean
}

interface Toast {
  id: number
  text: string
  tone: 'info' | 'success' | 'warn'
}

interface AppState {
  initialized: boolean
  labId: string
  view: View
  modal: Modal
  snapshot: BoardSnapshot
  stepDone: boolean[]
  finished: Record<string, boolean>
  trace: TraceEntry[]
  toast: Toast | null
  autoRunning: boolean
  speedMs: number
  selectedStep: number
  selectedChip: string
  scopeTab: 'scope' | 'trace'
  zoom: number
  panMode: boolean
  guideCollapsed: boolean
  sidebarCollapsed: boolean

  initApp: () => void
  selectLab: (id: string) => void
  setView: (view: View) => void
  setModal: (modal: Modal) => void
  setSwitch: (name: MainSwitch, value: number | boolean) => void
  setLddr3: (value: number | boolean) => void
  setLddr4: (value: number | boolean) => void
  setKd: (value: number) => void
  setUa: (value: number) => void
  setMk: (value: number) => void
  setSwc: (value: number | boolean) => void
  setSwa: (value: number | boolean) => void
  setProgMode: (mode: ProgMode) => void
  setRunMode: (mode: RunMode) => void
  setRunControl: (control: RunControl) => void
  setMicroMode: (value: boolean) => void
  setJa4: (value: boolean) => void
  setCarryHigh: (value: boolean) => void
  toggleMainSwitch: (name: MainSwitch) => void
  pulse: () => void
  resetSystem: () => void
  runStep: (index: number) => void
  runAllSteps: () => void
  runUntilOutput: () => void
  startContinuous: () => void
  stopContinuous: () => void
  toggleContinuous: () => void
  setSpeedMs: (ms: number) => void
  writeRomWord: (addr: number, word: number) => void
  loadDefaultRom: () => void
  importRom: (words: number[]) => void
  dismissToast: () => void
  showToast: (text: string, tone?: Toast['tone']) => void
  selectStep: (index: number) => void
  selectChip: (ref: string) => void
  setScopeTab: (tab: 'scope' | 'trace') => void
  setZoom: (zoom: number) => void
  setPanMode: (v: boolean) => void
  setGuideCollapsed: (v: boolean) => void
  setSidebarCollapsed: (v: boolean) => void
}

const LS_ROM = 'dvcc.rom.v1'
const LS_FINISHED = 'dvcc.finished.v1'
const LS_LAB = 'dvcc.lab.v1'

let traceSeq = 1
let toastSeq = 1

function loadFinished(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(LS_FINISHED)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveFinished(finished: Record<string, boolean>) {
  try {
    localStorage.setItem(LS_FINISHED, JSON.stringify(finished))
  } catch {
    /* storage may be unavailable */
  }
}

function persistRom() {
  try {
    localStorage.setItem(LS_ROM, JSON.stringify(board.getRom()))
  } catch {
    /* ignore */
  }
}

function hex(v: number, digits = 2): string {
  return (v >>> 0).toString(16).toUpperCase().padStart(digits, '0')
}

function makeMicroTrace(addr: number | null, mir: number, snap: BoardSnapshot): TraceEntry {
  const comment = addr === null ? '' : MICRO_COMMENTS[addr] ?? ''
  const fields = decodeMicro(mir)
  return {
    id: traceSeq++,
    cycle: snap.pulseCount,
    kind: 'micro',
    addr,
    mir,
    bus: snap.busLow.value,
    busHigh: snap.busHigh.value,
    text: addr === null ? `µIR=${microToHex(mir)}` : `${hex(addr)} · ${comment || '微指令'}`,
    detail: `µIR=${microToHex(mir)}  A=${fields.a} B=${fields.b} C=${fields.c} UA=${hex(fields.ua)} → µPC=${hex(snap.upc)} · BUS=${hex(snap.busLow.value)}`,
    conflict: snap.drivers.conflict,
  }
}

function makeManualTrace(before: BoardSnapshot, after: BoardSnapshot): TraceEntry {
  const changes: string[] = []
  if (after.dr1 !== before.dr1) changes.push(`DR1=${hex(after.dr1)}H`)
  if (after.dr2 !== before.dr2) changes.push(`DR2=${hex(after.dr2)}H`)
  if (after.dr3 !== before.dr3) changes.push(`DR3=${hex(after.dr3)}H`)
  if (after.dr4 !== before.dr4) changes.push(`DR4=${hex(after.dr4)}H`)
  if (after.shift !== before.shift) changes.push(`299=${hex(after.shift)}H`)
  if (after.ar !== before.ar) changes.push(`AR=${hex(after.ar)}H`)
  if (after.outLatch !== before.outLatch) changes.push(`OUT=${hex(after.outLatch)}H`)
  if (after.cy !== before.cy) changes.push(`CY=${after.cy}`)
  if (after.ir !== before.ir) changes.push(`IR=${hex(after.ir)}H`)
  if (after.r0 !== before.r0) changes.push(`R0=${hex(after.r0)}H`)
  if (after.ram[after.ar] !== before.ram[before.ar]) changes.push(`RAM[${hex(after.ar)}]=${hex(after.ram[after.ar])}H`)
  const addrText = after.selMicro ? '' : 'T4↑ '
  const text = changes.length ? `${addrText}${changes.join(' · ')}` : `${after.main.LDAR ? 'T3↑ ' : ''}脉冲完成 · BUS=${hex(after.busLow.value)}H`
  return {
    id: traceSeq++,
    cycle: after.pulseCount,
    kind: 'manual',
    addr: null,
    mir: null,
    bus: after.busLow.value,
    busHigh: after.busHigh.value,
    text,
    detail: `DR1=${hex(after.dr1)} DR2=${hex(after.dr2)} DR3=${hex(after.dr3)} DR4=${hex(after.dr4)} · LZD=${hex(after.busLow.value)}${after.busHigh.value ? ` / 高字节 ${hex(after.busHigh.value)}` : ''}`,
    conflict: after.drivers.conflict,
  }
}

type SetState = (
  partial: Partial<AppState> | ((state: AppState) => Partial<AppState>),
) => void

function addTrace(entries: TraceEntry[], extra?: TraceEntry[]): TraceEntry[] {
  const merged = [...entries, ...(extra ?? [])]
  return merged.slice(-160)
}

export const useApp = create<AppState>((set, get) => {
  /** Execute action DSL directly on the circuit, gathering trace entries. */
  function executeActions(actions: LabAction[], collectTrace = true): TraceEntry[] {
    const entries: TraceEntry[] = []
    for (const action of actions) {
      switch (action.type) {
        case 'reset':
          board.reset()
          break
        case 'main':
          board.setMainSwitch(action.name, action.value)
          break
        case 'lddr3':
          board.setLddr3(action.value)
          break
        case 'lddr4':
          board.setLddr4(action.value)
          break
        case 'kd':
          board.setKd(action.value)
          break
        case 'ua':
          board.setUa(action.value)
          break
        case 'mk':
          board.setMk(action.value)
          break
        case 'swc':
          board.setSwc(action.value)
          break
        case 'swa':
          board.setSwa(action.value)
          break
        case 'prog':
          board.setProgMode(action.value)
          break
        case 'runMode':
          board.setRunMode(action.value)
          break
        case 'runControl':
          board.setRunControl(action.value)
          break
        case 'micro':
          board.setMicroMode(action.value)
          break
        case 'ja4':
          board.setJa4(action.value)
          break
        case 'carryHigh':
          board.setCarryHigh(action.value)
          break
        case 'pulse': {
          const before = board.snapshot()
          const result = board.pulse()
          if (collectTrace) {
            const after = board.snapshot()
            if (after.selMicro && after.progMode === 'run') entries.push(makeMicroTrace(result.executedAddr, after.mir, after))
            else if (after.selMicro && after.progMode === 'write') {
              entries.push({
                id: traceSeq++,
                cycle: after.pulseCount,
                kind: 'system',
                addr: action.type === 'pulse' ? null : null,
                mir: null,
                bus: after.busLow.value,
                busHigh: after.busHigh.value,
                text: `编程写 · ROM[${hex(board.snapshot().ua)}]=${microToHex(after.mk)}`,
                detail: `UA 开关选地址 0x${hex(board.snapshot().ua)}，MK24–1 数据 0x${microToHex(after.mk)} → 写入 28C16`,
                conflict: false,
              })
            } else if (after.selMicro && after.progMode === 'read') {
              entries.push(makeMicroTrace(after.lastExecAddr, after.mir, after))
            } else {
              entries.push(makeManualTrace(before, after))
            }
          }
          break
        }
        case 'pulses': {
          for (let i = 0; i < action.count; i++) {
            const before = board.snapshot()
            const result = board.pulse()
            if (collectTrace) {
              const after = board.snapshot()
              if (after.selMicro && after.progMode === 'run') entries.push(makeMicroTrace(result.executedAddr, after.mir, after))
              else if (after.selMicro) entries.push(makeMicroTrace(after.lastExecAddr, after.mir, after))
              else entries.push(makeManualTrace(before, after))
            }
          }
          break
        }
        case 'runUntilOutput': {
          const max = action.max ?? 400
          for (let i = 0; i < max; i++) {
            const before = board.snapshot()
            const result = board.pulse()
            if (collectTrace) {
              const after = board.snapshot()
              entries.push(after.selMicro ? makeMicroTrace(result.executedAddr, after.mir, after) : makeManualTrace(before, after))
            }
            if (result.load) break
          }
          break
        }
        case 'ram':
          board.loadRam(action.program)
          break
        case 'ramClear':
          board.clearRam()
          break
        case 'romDefault':
          board.loadDefaultRom()
          persistRom()
          break
        case 'rom':
          board.writeRom(action.addr, action.word)
          persistRom()
          break
      }
    }
    return entries
  }

  function sync(set: SetState, getState: () => AppState, extraTrace?: TraceEntry[], extra?: Partial<AppState>) {
    const state = getState()
    const snap = board.snapshot()
    const lab = getLab(state.labId)
    const stepDone = state.stepDone.map((done, i) => (lab.steps[i] ? done || lab.steps[i].done(snap) : done))
    if (stepDone.length !== lab.steps.length) {
      // lab changed size; recompute from scratch
    }
    const finished = { ...state.finished }
    const allDone = lab.steps.length > 0 && stepDone.every(Boolean)
    if (allDone && !finished[lab.id]) {
      finished[lab.id] = true
      saveFinished(finished)
      const toast = { id: toastSeq++, text: `实验${lab.num}「${lab.title}」全部完成`, tone: 'success' as const }
      set({ snapshot: snap, stepDone, finished, trace: addTrace(state.trace, extraTrace), toast, ...(extra ?? {}) })
      return
    }
    const autoRunning =
      state.autoRunning &&
      snap.selMicro &&
      snap.progMode === 'run' &&
      snap.runControl === 'run' &&
      snap.runMode === 'continuous' &&
      (extra?.autoRunning ?? true)
        ? true
        : false
    set({
      snapshot: snap,
      stepDone,
      finished,
      trace: addTrace(state.trace, extraTrace),
      autoRunning: extra?.autoRunning ?? autoRunning,
      ...extra,
    })
  }

  return {
    initialized: false,
    labId: 'lab1',
    view: 'bench',
    modal: null,
    snapshot: board.snapshot(),
    stepDone: new Array(getLab('lab1').steps.length).fill(false),
    finished: {},
    trace: [],
    toast: null,
    autoRunning: false,
    speedMs: 320,
    selectedStep: 0,
    selectedChip: 'U31',
    scopeTab: 'scope',
    zoom: 1,
    panMode: false,
    guideCollapsed: false,
    sidebarCollapsed: false,

    initApp: () => {
      if (get().initialized) return
      const finished = loadFinished()
      try {
        const raw = localStorage.getItem(LS_ROM)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed) && parsed.length === MICRO_ROM_SIZE) board.loadRom(parsed)
        }
      } catch {
        /* ignore */
      }
      let last = 'lab1'
      try {
        const saved = localStorage.getItem(LS_LAB)
        if (saved && ALL_LABS.some((l) => l.id === saved)) last = saved
      } catch {
        /* ignore */
      }
      set({ initialized: true, finished })
      get().selectLab(last)
    },

    selectLab: (id: string) => {
      const lab = getLab(id)
      try {
        localStorage.setItem(LS_LAB, lab.id)
      } catch {
        /* ignore */
      }
      set({
        labId: lab.id,
        view: 'bench',
        modal: null,
        trace: [],
        stepDone: new Array(lab.steps.length).fill(false),
        selectedStep: 0,
        autoRunning: false,
        toast: null,
      })
      executeActions(lab.preset, false)
      sync(set, get, [], { autoRunning: false })
      const snap = board.snapshot()
      const stepDone = lab.steps.map((s) => s.done(snap))
      set({ stepDone })
      get().showToast(`已载入 ${lab.num ? `实验${lab.num} · ` : ''}${lab.title}，接线与初始开关已按预设配置`, 'info')
    },

    setView: (view) => set({ view }),
    setModal: (modal) => set({ modal }),

    setSwitch: (name, value) => {
      board.setMainSwitch(name, value)
      sync(set, get)
    },
    setLddr3: (value) => {
      board.setLddr3(value)
      sync(set, get)
    },
    setLddr4: (value) => {
      board.setLddr4(value)
      sync(set, get)
    },
    setKd: (value) => {
      board.setKd(value)
      sync(set, get)
    },
    setUa: (value) => {
      board.setUa(value)
      sync(set, get)
    },
    setMk: (value) => {
      board.setMk(value)
      sync(set, get)
    },
    setSwc: (value) => {
      board.setSwc(value)
      sync(set, get)
    },
    setSwa: (value) => {
      board.setSwa(value)
      sync(set, get)
    },
    setProgMode: (mode) => {
      board.setProgMode(mode)
      sync(set, get)
    },
    setRunMode: (mode) => {
      board.setRunMode(mode)
      sync(set, get, [], { autoRunning: mode === 'continuous' ? get().autoRunning : false })
    },
    setRunControl: (control) => {
      board.setRunControl(control)
      sync(set, get)
    },
    setMicroMode: (value) => {
      board.setMicroMode(value)
      sync(set, get)
    },
    setJa4: (value) => {
      board.setJa4(value)
      sync(set, get)
    },
    setCarryHigh: (value) => {
      board.setCarryHigh(value)
      sync(set, get)
    },
    toggleMainSwitch: (name) => {
      board.setMainSwitch(name, board.snapshot().main[name] ? 0 : 1)
      sync(set, get)
    },

    pulse: () => {
      const entries = executeActions([{ type: 'pulse' }])
      sync(set, get, entries)
    },

    resetSystem: () => {
      board.reset()
      const snap = board.snapshot()
      const entry: TraceEntry = {
        id: traceSeq++,
        cycle: snap.pulseCount,
        kind: 'system',
        addr: null,
        mir: null,
        bus: snap.busLow.value,
        busHigh: snap.busHigh.value,
        text: '总清：µPC、PC、AR、IR、DR、R0、OUT、CY、ZI 清零（RAM/EEPROM 保持不变）',
        conflict: false,
      }
      sync(set, get, [entry], { autoRunning: false })
    },

    runStep: (index: number) => {
      const state = get()
      const lab = getLab(state.labId)
      const step = lab.steps[index]
      if (!step) return
      if (index > 0 && !state.stepDone[index - 1]) {
        state.showToast('请先完成上一步，或使用「一键演示」', 'warn')
        return
      }
      const entries = executeActions(step.actions)
      set({ selectedStep: index })
      sync(set, get, entries)
      const after = board.snapshot()
      if (!get().stepDone[index] && step.done(after)) {
        const stepDone = get().stepDone.slice()
        stepDone[index] = true
        set({ stepDone })
      }
    },

    runAllSteps: () => {
      const state = get()
      const lab = getLab(state.labId)
      if (lab.steps.length === 0) return
      let entries: TraceEntry[] = []
      set({ autoRunning: false })
      for (let i = 0; i < lab.steps.length; i++) {
        const list = executeActions(lab.steps[i].actions)
        entries = entries.concat(list)
        sync(set, get, list)
        set({ selectedStep: i })
      }
      get().showToast(`已逐步执行「${lab.title}」全部 ${lab.steps.length} 步`, 'success')
    },

    runUntilOutput: () => {
      const entries = executeActions([{ type: 'runUntilOutput', max: 400 }])
      sync(set, get, entries, { autoRunning: false })
      const s = board.snapshot()
      if (s.selMicro) get().showToast(`已运行 ${entries.length} 个微周期，数码管输出 ${hex(s.outLatch)}H`, 'success')
    },

    startContinuous: () => {
      const ids: LabAction[] = []
      const snap = get().snapshot
      if (snap.runMode !== 'continuous') ids.push({ type: 'runMode', value: 'continuous' })
      if (snap.runControl !== 'run') ids.push({ type: 'runControl', value: 'run' })
      if (snap.progMode !== 'run') ids.push({ type: 'prog', value: 'run' })
      executeActions(ids, false)
      sync(set, get, [], { autoRunning: true })
    },

    stopContinuous: () => {
      set({ autoRunning: false })
      get().showToast('已停止连续运行（运行控制保持“运行”，可再次启动）', 'info')
    },

    toggleContinuous: () => {
      if (get().autoRunning) get().stopContinuous()
      else get().startContinuous()
    },

    setSpeedMs: (ms) => set({ speedMs: Math.max(60, Math.min(2000, ms)) }),

    writeRomWord: (addr, word) => {
      board.writeRom(addr, word)
      persistRom()
      sync(set, get)
    },

    loadDefaultRom: () => {
      board.loadDefaultRom()
      persistRom()
      sync(set, get)
      get().showToast('已恢复默认控制存储器（ROM 00H–1DH）', 'success')
    },

    importRom: (words) => {
      board.loadRom(words)
      persistRom()
      sync(set, get)
      get().showToast(`已导入 ${words.length} 个微指令字`, 'success')
    },

    dismissToast: () => set({ toast: null }),
    showToast: (text, tone = 'info') => set({ toast: { id: toastSeq++, text, tone } }),
    selectStep: (index) => set({ selectedStep: index }),
    selectChip: (ref) => set({ selectedChip: ref }),
    setScopeTab: (tab) => set({ scopeTab: tab }),
    setZoom: (zoom) => set({ zoom: Math.max(0.7, Math.min(2.6, zoom)) }),
    setPanMode: (v) => set({ panMode: v }),
    setGuideCollapsed: (v) => set({ guideCollapsed: v }),
    setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  }
})

export { LABS, ALL_LABS }
export function currentLab(): Lab {
  return getLab(useApp.getState().labId)
}
