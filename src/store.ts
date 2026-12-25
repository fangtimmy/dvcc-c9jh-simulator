import { create } from 'zustand'
import { Board, type BoardSnapshot, type MainSwitch, type ProgMode, type RunControl, type RunMode } from './sim/board'
import { ALL_LABS, getLab, LABS, type Lab, type LabAction } from './labs'
import { MICRO_COMMENTS, microToHex, decodeMicro, defaultRom, MICRO_ROM_SIZE, type MicroMode } from './sim/microcode'
import { validateProgram, type ProgramImage } from './sim/programFile'
import { guidePages, pageReady, type GuidePage } from './learning'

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
  pages: GuidePage[]
  guideIndex: number
  guideCount: number
  guideHistory: BoardSnapshot[]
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
  setExtAnalog: (value: number) => void
  toggleMainSwitch: (name: MainSwitch) => void
  pulse: () => void
  resetSystem: () => void
  runStep: (index: number) => void
  runGuideTask: (single?: boolean) => void
  nextGuidePage: () => void
  viewGuidePage: (index: number) => void
  restartGuidePage: () => void
  runAllSteps: () => void
  runUntilOutput: () => void
  startContinuous: () => void
  stopContinuous: () => void
  toggleContinuous: () => void
  setSpeedMs: (ms: number) => void
  writeRomWord: (addr: number, word: number) => void
  loadDefaultRom: () => void
  importRom: (words: number[]) => void
  importProgram: (image: ProgramImage) => void
  setDecoderMode: (mode: MicroMode) => void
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
const legacyRom = defaultRom()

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
    const { microMode, rom } = board.snapshot()
    localStorage.setItem(LS_ROM, JSON.stringify({ mode: microMode, rom }))
  } catch {
    /* ignore */
  }
}

function restoreRom() {
  try {
    const raw = localStorage.getItem(LS_ROM)
    if (!raw) return
    const parsed = JSON.parse(raw)
    const { mode, rom } = Array.isArray(parsed) ? { mode: 'legacy', rom: parsed } : parsed
    if ((mode !== 'legacy' && mode !== 'dvcc') || !Array.isArray(rom) || rom.length !== MICRO_ROM_SIZE) return
    validateProgram({ mode, rom, ram: {} })
    board.setDecoderMode(mode)
    board.loadRom(rom)
  } catch {
    /* Storage may be unavailable, or an old image may be malformed. */
  }
}

function hex(v: number, digits = 2): string {
  return (v >>> 0).toString(16).toUpperCase().padStart(digits, '0')
}

function makeMicroTrace(addr: number | null, mir: number, snap: BoardSnapshot): TraceEntry {
  const comment = snap.microMode === 'legacy' && addr !== null && legacyRom[addr] === mir ? MICRO_COMMENTS[addr] : ''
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
    detail: `µIR=${microToHex(mir)}  WE=${fields.we} B1B0=${fields.b1}${fields.b0} A=${fields.a} B=${fields.b} C=${fields.c} UA=${hex(fields.ua)} → µPC=${hex(snap.upc)} · BUS=${hex(snap.busLow.value)}`,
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
  if (after.r1 !== before.r1) changes.push(`R1=${hex(after.r1)}H`)
  if (after.r2 !== before.r2) changes.push(`R2=${hex(after.r2)}H`)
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
    let romChanged = false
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
        case 'pulse':
        case 'pulses':
        case 'runUntilOutput': {
          let max = 1
          if (action.type === 'pulses') max = action.count
          if (action.type === 'runUntilOutput') max = action.max ?? 400
          for (let i = 0; i < max; i++) {
            const before = collectTrace && board.netLevel('CFG_MICRO') !== 1 ? board.snapshot() : null
            const result = board.pulse()
            if (result.wroteRom) romChanged = true
            if (collectTrace) {
              const after = board.snapshot()
              if (after.progMode !== 'run' && after.selMicro) {
                const writing = after.progMode === 'write'
                const word = writing ? after.mk : after.mir
                entries.push({
                  id: traceSeq++,
                  cycle: after.pulseCount,
                  kind: 'system',
                  addr: after.ua,
                  mir: word,
                  bus: after.busLow.value,
                  busHigh: after.busHigh.value,
                  text: `编程${writing ? '写' : '读'} · ROM[${hex(after.ua)}]=${microToHex(word)}`,
                  detail: writing ? 'MK24–1 → 28C16' : '28C16 → µIR',
                  conflict: false,
                })
              } else if (after.selMicro) {
                entries.push(makeMicroTrace(result.executedAddr, after.mir, after))
              } else {
                entries.push(makeManualTrace(before!, after))
              }
            }
            if (action.type === 'runUntilOutput' && result.load) break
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
          romChanged = true
          break
        case 'dvccRom':
          board.setDecoderMode('dvcc')
          board.loadRom(action.words)
          romChanged = true
          break
        case 'rom':
          board.writeRom(action.addr, action.word)
          romChanged = true
          break
        case 'extChip':
          board.setExtChip(action.value)
          break
        case 'extAnalog':
          board.setExtAnalog(action.value)
          break
        case 'dpWrite':
          board.dpWrite(action.side, action.addr, action.value)
          break
        case 'dpRead':
          board.dpRead(action.side, action.addr)
          break
        case 'riscLoad':
          board.loadRisc(action.program)
          break
        case 'riscReset':
          board.resetRisc()
          break
        case 'riscStep':
          board.stepRisc(action.count)
          break
      }
    }
    // Startup applies the last lab's wiring before restoring the user's ROM.
    if (romChanged && get().initialized) persistRom()
    return entries
  }

  function sync(set: SetState, getState: () => AppState, extraTrace?: TraceEntry[], extra?: Partial<AppState>) {
    const state = getState()
    const snap = board.snapshot()
    const lab = getLab(state.labId)
    const stepDone = (extra?.stepDone ?? state.stepDone).slice()
    const index = extra?.guideIndex ?? state.guideIndex
    const page = state.pages[index]
    if (page && !page.action && page.step === stepDone.indexOf(false) && lab.steps[page.step].done(snap)) {
      stepDone[page.step] = true
    }
    const finished = { ...state.finished }
    const allDone = lab.steps.length > 0 && stepDone.every(Boolean)
    if (allDone && !finished[lab.id]) {
      finished[lab.id] = true
      saveFinished(finished)
      const toast = { id: toastSeq++, text: `实验${lab.num}「${lab.title}」全部完成`, tone: 'success' as const }
      set({ ...extra, snapshot: snap, stepDone, finished, trace: addTrace(state.trace, extraTrace), toast })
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
      ...extra,
      snapshot: snap,
      stepDone,
      finished,
      trace: addTrace(state.trace, extraTrace),
      autoRunning: extra?.autoRunning ?? autoRunning,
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
    pages: guidePages(getLab('lab1')),
    guideIndex: 0,
    guideCount: 0,
    guideHistory: [],
    selectedChip: 'U31',
    scopeTab: 'scope',
    zoom: 1,
    panMode: false,
    guideCollapsed: false,
    sidebarCollapsed: false,

    initApp: () => {
      if (get().initialized) return
      const finished = loadFinished()
      let last = 'lab1'
      try {
        const saved = localStorage.getItem(LS_LAB)
        if (saved && ALL_LABS.some((l) => l.id === saved)) last = saved
      } catch {
        /* ignore */
      }
      set({ finished })
      get().selectLab(last)
      restoreRom()
      set({ initialized: true, snapshot: board.snapshot() })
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
        pages: guidePages(lab),
        guideIndex: 0,
        guideCount: 0,
        guideHistory: [],
        autoRunning: false,
        toast: null,
      })
      board.setExtChip('none')
      executeActions(lab.preset, false)
      set({ snapshot: board.snapshot() })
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
    setExtAnalog: (value) => {
      board.setExtAnalog(value)
      sync(set, get)
    },
    toggleMainSwitch: (name) => {
      board.setMainSwitch(name, board.snapshot().main[name] ? 0 : 1)
      sync(set, get)
    },

    pulse: () => {
      const state = get()
      const page = state.pages[state.guideIndex]
      const manualPulse = page?.action?.type === 'pulse' || page?.action?.type === 'pulses'
      if (manualPulse && !state.autoRunning && state.guideIndex === state.guideHistory.length && state.guideCount < page.count) {
        state.runGuideTask(true)
        return
      }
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
        text: '总清 · µPC、PC、AR、IR、DR、R0–R2、OUT、CY、ZI 清零，保留 RAM 和 EEPROM',
        conflict: false,
      }
      const state = get()
      const resetting = state.pages[state.guideIndex]?.action?.type === 'reset' && state.guideIndex === state.guideHistory.length
      sync(set, get, [entry], { autoRunning: false, guideCount: resetting ? 1 : state.guideCount })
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
      const first = state.pages.findIndex(page => page.step === index)
      const history = state.guideHistory.slice(0, first)
      if (history.length < first) history.push(state.snapshot)
      const entries: TraceEntry[] = []
      for (const action of step.actions) {
        entries.push(...executeActions([action]))
        if (state.pages[history.length]?.action === action) history.push(board.snapshot())
      }
      sync(set, get, entries, {
        stepDone: state.stepDone.map((done, i) => i < index && done),
        selectedStep: index, guideIndex: history.length, guideHistory: history,
        guideCount: 0, autoRunning: false, toast: null,
      })
      if (!step.done(get().snapshot)) state.showToast('实测值与预期不符，请核对接线和程序。', 'warn')
    },

    runGuideTask: (single = false) => {
      const { pages, guideIndex, guideCount, guideHistory, snapshot } = get()
      const page = pages[guideIndex]
      if (!page?.action || guideIndex !== guideHistory.length || pageReady(page, snapshot, guideCount)) return
      const count = single ? 1 : page.count - guideCount
      const action = page.action
      const counted = action.type === 'pulses' || action.type === 'riscStep'
      const entries = executeActions([counted ? { ...action, count } : action])
      sync(set, get, entries, { guideCount: page.setting ? 0 : guideCount + count, autoRunning: false, toast: null })
    },

    viewGuidePage: (index) => {
      const state = get()
      const page = state.pages[index]
      if (!page || index > state.guideHistory.length) return
      set({ guideIndex: index, selectedStep: page.step, toast: null })
    },

    nextGuidePage: () => {
      const state = get()
      const { guideIndex, pages, snapshot, guideCount, guideHistory } = state
      const current = pages[guideIndex]
      const next = pages[guideIndex + 1]
      if (!next) return
      if (guideIndex < guideHistory.length) return state.viewGuidePage(guideIndex + 1)
      if (current.action ? !pageReady(current, snapshot, guideCount) : !state.stepDone[current.step]) return
      sync(set, get, [], {
        guideIndex: guideIndex + 1, guideCount: 0, selectedStep: next.step,
        guideHistory: [...guideHistory, snapshot], toast: null,
      })
    },

    restartGuidePage: () => {
      const { labId, guideIndex, pages } = get()
      const page = pages[guideIndex]
      if (!page) return
      const target = page.action ? guideIndex : pages.findIndex(item => item.step === page.step)
      get().selectLab(labId)
      for (let index = 0; index < target; index++) {
        if (pages[index].action) get().runGuideTask()
        get().nextGuidePage()
        if (get().guideIndex === index) return
      }
    },

    runAllSteps: () => {
      const state = get()
      const lab = getLab(state.labId)
      if (lab.steps.length === 0) return
      set({ autoRunning: false, toast: null, stepDone: lab.steps.map(() => false), guideIndex: 0, guideHistory: [], guideCount: 0 })
      board.reset()
      for (let i = 0; i < lab.steps.length; i++) {
        const step = lab.steps[i]
        get().runStep(i)
        if (!step.done(get().snapshot)) {
          state.showToast(`第 ${i + 1} 步实测值与预期不符，请核对接线和程序。`, 'warn')
          return
        }
      }
      get().showToast(`已完成「${lab.title}」演示`, 'success')
    },

    runUntilOutput: () => {
      const before = get().snapshot
      if (!before.selMicro || before.progMode !== 'run' || before.runControl !== 'run') {
        get().showToast('请将 JA6 置于微控，编程开关与运行控制都置于运行', 'warn')
        return
      }
      const entries = executeActions([{ type: 'runUntilOutput', max: 400 }])
      sync(set, get, entries, { autoRunning: false })
      const after = get().snapshot
      if (after.loadCount > before.loadCount) {
        get().showToast(`已运行 ${entries.length} 个微周期，数码管输出 ${hex(after.outLatch)}H`, 'success')
      } else {
        get().showToast(`运行 ${entries.length} 个微周期后超时，未检测到 OUT 锁存脉冲`, 'warn')
      }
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
      get().importProgram({ mode: 'legacy', rom: legacyRom, ram: {} })
      get().showToast('已恢复默认控制存储器（ROM 00H–1DH）', 'success')
    },

    setDecoderMode: mode => {
      board.setDecoderMode(mode)
      persistRom()
      sync(set, get, [], { autoRunning: false })
    },

    importProgram: image => {
      validateProgram(image)
      const romCount = Object.keys(image.rom).length
      const ramCount = Object.keys(image.ram).length
      if (romCount) {
        const merged = board.getRom().map((word, index) => image.rom[index] ?? word)
        board.loadRom(merged)
      }
      if (ramCount) board.loadRam(image.ram)
      if (image.mode) {
        board.setDecoderMode(image.mode)
        board.setMicroMode(true)
        board.setProgMode('run')
        board.setRunControl('run')
        board.setRunMode('single')
        board.setSwc(1)
        board.setSwa(1)
        board.reset()
      }
      if (image.mode || romCount) persistRom()
      sync(set, get, [], { autoRunning: false })
      get().showToast(`已导入 ROM ${romCount} 字、RAM ${ramCount} 字节`, 'success')
    },

    importRom: (words) => {
      board.loadRom(words)
      persistRom()
      sync(set, get)
      get().showToast(`已导入 ${words.length} 个微指令字`, 'success')
    },

    dismissToast: () => set({ toast: null }),
    showToast: (text, tone = 'info') => set({ toast: { id: toastSeq++, text, tone } }),
    selectStep: (index) => {
      const state = get()
      const page = state.pages.findIndex(item => item.step === index)
      if (page === state.guideHistory.length + 1 && state.stepDone[index - 1]) state.nextGuidePage()
      else state.viewGuidePage(page)
    },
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
