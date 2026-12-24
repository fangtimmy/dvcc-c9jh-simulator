import {
  Simulator,
  type Level,
  L0,
  L1,
  LX,
  LZ,
  WEAK,
  STRONG,
  andGate,
  orGate,
  inv,
  bitsToNumber,
  levelName,
} from './kernel'
import {
  create74LS181,
  create74LS245,
  create74LS273,
  create74LS374,
  create74LS299,
  create74LS161,
  create74LS74,
  createSRAM6264,
  create28C16,
  createDecoder,
  type SramHandle,
  type EepromHandle,
} from './chips'
import { Extensions, type ExtChip, type ExtSnapshot } from './extensions'
import { Risc, type RiscSnapshot } from './risc'
import {
  MICRO_ROM_SIZE,
  type MicroMode,
  decodeMicro,
  defaultRom,
  p1Target,
  p4Target,
  microToHex,
  aluFunctionName,
} from './microcode'

export const MAIN_SWITCHES = [
  'LDPC',
  'PCB',
  'WE',
  'CE',
  'LOAD',
  'LDAR',
  'SWB',
  'AR',
  'LDDR2',
  'LDDR1',
  '299B',
  'ALUB',
] as const
export type MainSwitch = (typeof MAIN_SWITCHES)[number]

export type ProgMode = 'run' | 'read' | 'write'
export type RunMode = 'single' | 'continuous'
export type RunControl = 'run' | 'stop'

export interface BusReading {
  value: number
  unknown: boolean
  levels?: Level[]
}

export interface BusDriverState {
  sw: boolean
  alu: boolean
  shift: boolean
  ram: boolean
  pc: boolean
  ext: boolean
  r0: boolean
  r1: boolean
  r2: boolean
  count: number
  conflict: boolean
}

export interface BoardSnapshot {
  main: Record<MainSwitch, 0 | 1>
  lddr3: 0 | 1
  lddr4: 0 | 1
  kd: number
  ua: number
  mk: number
  swc: 0 | 1
  swa: 0 | 1
  progMode: ProgMode
  runMode: RunMode
  runControl: RunControl
  selMicro: boolean
  microMode: MicroMode
  ja4: boolean
  carryHigh: boolean

  dr1: number
  dr2: number
  dr3: number
  dr4: number
  shift: number
  ar: number
  pc: number
  ir: number
  r0: number
  r1: number
  r2: number
  outLatch: number
  cy: 0 | 1
  zi: 0 | 1

  busLow: BusReading
  busHigh: BusReading
  aluF: number
  aluFHigh: number
  aluCarry: 0 | 1
  aluCarryLow: 0 | 1
  aluCarryHigh: 0 | 1
  aluFn: ReturnType<typeof decodeMicro>
  aluFnName: string

  upc: number
  mir: number
  lastExecAddr: number | null
  rom: number[]
  ram: number[]
  drivers: BusDriverState
  highDrivers: { alu: boolean }
  ext: ExtSnapshot
  risc: RiscSnapshot

  t: [Level, Level, Level, Level]
  pulseCount: number
  loadCount: number
  ticks: number
}

export interface PulseResult {
  executedAddr: number | null
  load: boolean
  wroteRom: boolean
}

type Arr8 = [number, number, number, number, number, number, number, number]

function makeArr(sim: Simulator, prefix: string, count: number): number[] {
  return Array.from({ length: count }, (_, i) => sim.addNet(`${prefix}${i}`))
}

type EffectiveKey = (typeof EFFECTIVE_KEYS)[number]

interface NetBag {
  GND: number
  VCC: number
  T: [number, number, number, number]
  CLR_N: number
  BUS: number[]
  HBUS: number[]
  KD: number[]
  UA: number[]
  MK: number[]
  SW: Record<MainSwitch, number>
  SW_LDDR3: number
  SW_LDDR4: number
  SWC: number
  SWA: number
  CFG_MICRO: number
  CFG_DVCC: number
  CFG_JA4: number
  CFG_CARRYHIGH: number
  CFG_PROGRUN: number
  CFG_PROGRD: number
  CFG_PROGWR: number
  CFG_CONT: number
  CFG_RUNCTRL: number
  A_DEC: number[]
  B_DEC: number[]
  C_DEC: number[]
  NEXT_UPC: number[]
  UPC: number[]
  MIR: number[]
  ROM_D: number[]
  ROM_A: number[]
  ROM_OE_N: number
  E: Record<EffectiveKey, number>
  DR1: Arr8
  DR2: Arr8
  DR3: Arr8
  DR4: Arr8
  AR: Arr8
  IR: Arr8
  R0: Arr8
  R1: Arr8
  R2: Arr8
  PC: Arr8
  OUT: Arr8
  SRQ: Arr8
  FL: Arr8
  FH: Arr8
  ALU_A: Arr8
  ALU_S: number[]
  ALU_M: number
  ALU_CN: number
  CARRY_L_MID: number
  CARRY_L_N: number
  CARRY_H_MID: number
  CARRY_H_N: number
  CY_Q: number
  ZI_Q: number
  CY_D: number
  ZI_D: number
  CLK_DR1: number
  CLK_DR2: number
  CLK_DR3: number
  CLK_DR4: number
  CLK_LDR0: number
  CLK_LDR1: number
  CLK_LDR2: number
  CLK_LDAR: number
  CLK_IR: number
  CLK_LOAD: number
  CLK_CY: number
  CLK_ZI: number
  CLK_MIR: number
  CLK_UPC: number
  CLK_UPC_EARLY: number
  T_MEM: number
  T_AR: number
  WR_PULSE: number
  RAM_CS_N: number
  RAM_OE_N: number
  RAM_WE_N: number
  PC_LD_N: number
  PC_INC_HIGH: number
  RCO_LOW: number
  RCO_HIGH: number
  PC_BUF_OE_N: number
  R0_BUF_OE_N: number
  R1_BUF_OE_N: number
  R2_BUF_OE_N: number
  SR_S0: number
  SR_S1: number
  SR_DS0: number
  SR_DS7: number
  SR_CY_EN: number
  SR_CY_D: number
}

const MUX_KEYS = [
  'LDDR1',
  'LDDR2',
  'LDDR3',
  'LDDR4',
  'LDAR',
  'LDIR',
  'LOAD',
  'PCINC',
  'PCLOAD',
  'ALUB_OE_N',
  'SWB_OE_N',
  'SR_OE_N',
  'WE',
  'CE',
  'AR_EN',
  'CN_SIG',
  'EXT_OE_N',
] as const

const EFFECTIVE_KEYS = [...MUX_KEYS, 'LDR0', 'LDR1', 'LDR2'] as const

export const DEFAULT_MAIN: Record<MainSwitch, 0 | 1> = {
  LDPC: 0,
  PCB: 1,
  WE: 0,
  CE: 1,
  LOAD: 0,
  LDAR: 0,
  SWB: 1,
  AR: 1,
  LDDR2: 0,
  LDDR1: 0,
  '299B': 1,
  ALUB: 1,
}

export class Board {
  readonly sim = new Simulator()
  readonly extensions = new Extensions()
  readonly risc = new Risc()
  readonly n: NetBag
  private sram!: SramHandle
  private eproms: EepromHandle[] = []
  private main: Record<MainSwitch, 0 | 1> = { ...DEFAULT_MAIN }
  private lddr3: 0 | 1 = 0
  private lddr4: 0 | 1 = 0
  private kd = 0
  private ua = 0
  private mk = 0
  private swc: 0 | 1 = 0
  private swa: 0 | 1 = 0
  private progMode: ProgMode = 'run'
  private runMode: RunMode = 'single'
  private runControl: RunControl = 'run'
  private selMicro = false
  private microMode: MicroMode = 'legacy'
  private ja4 = false
  private carryHigh = false
  private lastExecAddr: number | null = null
  private pulseCount = 0
  private loadCount = 0
  private ticks = 0

  private switchKeys!: Record<MainSwitch, number> & { LDDR3: number; LDDR4: number; SWC: number; SWA: number }
  private kdKeys!: number[]
  private uaKeys!: number[]
  private mkKeys!: number[]
  private cfgKeys!: Record<string, number>
  private clrKey!: number
  private timingKeys!: [number, number, number, number]
  private gndKey!: number
  private vccKey!: number
  private pullKeyLow!: number
  private pullKeyHigh!: number

  constructor() {
    this.n = this.makeNets()
    this.setupPullAndPower()
    this.buildDatapath()
    this.buildMemoryAndSequencer()
    this.buildGlue()
    this.watchScope()
    this.applyAllNets()
    this.sim.evalAll(0)
    this.sim.settle(500)
    this.loadDefaultRom()
    this.reset()
  }

  /* ---------------------------------------------------------------- */
  /* Net construction                                                  */
  /* ---------------------------------------------------------------- */

  private makeNets(): NetBag {
    const sim = this.sim
    const net = (name: string) => sim.addNet(name)
    const arr = (prefix: string, count: number) => makeArr(sim, prefix, count)
    const a8 = (prefix: string) => arr(prefix, 8) as Arr8
    const sw = {} as Record<MainSwitch, number>
    for (const name of MAIN_SWITCHES) sw[name] = net(`SW_${name}`)
    const E = {} as Record<EffectiveKey, number>
    for (const key of EFFECTIVE_KEYS) E[key] = net(`E_${key}`)

    return {
      GND: net('GND'),
      VCC: net('VCC'),
      T: [net('T1'), net('T2'), net('T3'), net('T4')],
      CLR_N: net('CLR_N'),
      BUS: a8('BUS'),
      HBUS: a8('HBUS'),
      KD: a8('KD'),
      UA: arr('UA', 6),
      MK: arr('MK', 24),
      SW: sw,
      SW_LDDR3: net('SW_LDDR3'),
      SW_LDDR4: net('SW_LDDR4'),
      SWC: net('SWC'),
      SWA: net('SWA'),
      CFG_MICRO: net('CFG_MICRO'),
      CFG_DVCC: net('CFG_DVCC'),
      CFG_JA4: net('CFG_JA4'),
      CFG_CARRYHIGH: net('CFG_CARRYHIGH'),
      CFG_PROGRUN: net('CFG_PROGRUN'),
      CFG_PROGRD: net('CFG_PROGRD'),
      CFG_PROGWR: net('CFG_PROGWR'),
      CFG_CONT: net('CFG_CONT'),
      CFG_RUNCTRL: net('CFG_RUNCTRL'),
      A_DEC: a8('A_DEC'),
      B_DEC: a8('B_DEC'),
      C_DEC: a8('C_DEC'),
      NEXT_UPC: arr('NEXT_UPC', 6),
      UPC: arr('UPC', 6),
      MIR: arr('MIR', 24),
      ROM_D: arr('ROM_D', 24),
      ROM_A: arr('ROM_A', 6),
      ROM_OE_N: net('ROM_OE_N'),
      E,
      DR1: a8('DR1_Q'),
      DR2: a8('DR2_Q'),
      DR3: a8('DR3_Q'),
      DR4: a8('DR4_Q'),
      AR: a8('AR_Q'),
      IR: a8('IR_Q'),
      R0: a8('R0_Q'),
      R1: a8('R1_Q'),
      R2: a8('R2_Q'),
      PC: a8('PC_Q'),
      OUT: a8('OUT_Q'),
      SRQ: a8('SRQ'),
      FL: a8('ALU_F_L'),
      FH: a8('ALU_F_H'),
      ALU_A: a8('ALU_A'),
      ALU_S: arr('ALU_S', 4),
      ALU_M: net('ALU_M'),
      ALU_CN: net('ALU_CN'),
      CARRY_L_MID: net('CARRY_L_MID'),
      CARRY_L_N: net('CARRY_L_N'),
      CARRY_H_MID: net('CARRY_H_MID'),
      CARRY_H_N: net('CARRY_H_N'),
      CY_Q: net('CY_Q'),
      ZI_Q: net('ZI_Q'),
      CY_D: net('CY_D'),
      ZI_D: net('ZI_D'),
      CLK_DR1: net('CLK_DR1'),
      CLK_DR2: net('CLK_DR2'),
      CLK_DR3: net('CLK_DR3'),
      CLK_DR4: net('CLK_DR4'),
      CLK_LDR0: net('CLK_LDR0'),
      CLK_LDR1: net('CLK_LDR1'),
      CLK_LDR2: net('CLK_LDR2'),
      CLK_LDAR: net('CLK_LDAR'),
      CLK_IR: net('CLK_IR'),
      CLK_LOAD: net('CLK_LOAD'),
      CLK_CY: net('CLK_CY'),
      CLK_ZI: net('CLK_ZI'),
      CLK_MIR: net('CLK_MIR'),
      CLK_UPC: net('CLK_UPC'),
      CLK_UPC_EARLY: net('CLK_UPC_EARLY'),
      T_MEM: net('T_MEM'),
      T_AR: net('T_AR'),
      WR_PULSE: net('WR_PULSE'),
      RAM_CS_N: net('RAM_CS_N'),
      RAM_OE_N: net('RAM_OE_N'),
      RAM_WE_N: net('RAM_WE_N'),
      PC_LD_N: net('PC_LD_N'),
      PC_INC_HIGH: net('PC_INC_HIGH'),
      RCO_LOW: net('RCO_LOW'),
      RCO_HIGH: net('RCO_HIGH'),
      PC_BUF_OE_N: net('PC_BUF_OE_N'),
      R0_BUF_OE_N: net('R0_BUF_OE_N'),
      R1_BUF_OE_N: net('R1_BUF_OE_N'),
      R2_BUF_OE_N: net('R2_BUF_OE_N'),
      SR_S0: net('SR_S0'),
      SR_S1: net('SR_S1'),
      SR_DS0: net('SR_DS0'),
      SR_DS7: net('SR_DS7'),
      SR_CY_EN: net('SR_CY_EN'),
      SR_CY_D: net('SR_CY_D'),
    }
  }

  private setupPullAndPower() {
    const sim = this.sim
    const n = this.n
    this.gndKey = sim.driverKey()
    this.vccKey = sim.driverKey()
    sim.drive(n.GND, this.gndKey, L0)
    sim.drive(n.VCC, this.vccKey, L1)
    this.switchKeys = {
      ...(Object.fromEntries(MAIN_SWITCHES.map((s) => [s, sim.driverKey()])) as Record<MainSwitch, number>),
      LDDR3: sim.driverKey(),
      LDDR4: sim.driverKey(),
      SWC: sim.driverKey(),
      SWA: sim.driverKey(),
    }
    this.kdKeys = n.KD.map(() => sim.driverKey())
    this.uaKeys = n.UA.map(() => sim.driverKey())
    this.mkKeys = n.MK.map(() => sim.driverKey())
    this.cfgKeys = {}
    for (const key of [
      'MICRO',
      'DVCC',
      'JA4',
      'CARRYHIGH',
      'PROGRUN',
      'PROGRD',
      'PROGWR',
      'CONT',
      'RUNCTRL',
      'CLR',
    ]) {
      this.cfgKeys[key] = sim.driverKey()
    }
    this.clrKey = this.cfgKeys.CLR
    this.timingKeys = [sim.driverKey(), sim.driverKey(), sim.driverKey(), sim.driverKey()]
    n.T.forEach((t, i) => sim.drive(t, this.timingKeys[i], L0))

    // Resistor packs RP1/RP2: weak pull-downs on both data buses.
    this.pullKeyLow = sim.driverKey()
    this.pullKeyHigh = sim.driverKey()
    n.BUS.forEach((b) => sim.drive(b, this.pullKeyLow, L0, WEAK))
    n.HBUS.forEach((b) => sim.drive(b, this.pullKeyHigh, L0, WEAK))
  }

  /* ---------------------------------------------------------------- */
  /* Real ICs                                                          */
  /* ---------------------------------------------------------------- */

  private buildDatapath() {
    const sim = this.sim
    const n = this.n
    const VCC = n.VCC

    // Low byte ALU: two 74LS181 slices with carry chain.
    create74LS181(sim, {
      ref: 'U31',
      a: n.ALU_A.slice(0, 4),
      b: n.DR2.slice(0, 4),
      s: n.ALU_S,
      m: n.ALU_M,
      cn: n.ALU_CN,
      f: n.FL.slice(0, 4) as number[],
      cn4: n.CARRY_L_MID,
    })
    create74LS181(sim, {
      ref: 'U32',
      a: n.ALU_A.slice(4, 8),
      b: n.DR2.slice(4, 8),
      s: n.ALU_S,
      m: n.ALU_M,
      cn: n.CARRY_L_MID,
      f: n.FL.slice(4, 8) as number[],
      cn4: n.CARRY_L_N,
    })
    // High byte ALU: U31H / U32H, chained from low-byte CN4 (ZI2/CN4 jumper).
    create74LS181(sim, {
      ref: 'U31H',
      a: n.DR3.slice(0, 4),
      b: n.DR4.slice(0, 4),
      s: n.ALU_S,
      m: n.ALU_M,
      cn: n.CARRY_L_N,
      f: n.FH.slice(0, 4) as number[],
      cn4: n.CARRY_H_MID,
    })
    create74LS181(sim, {
      ref: 'U32H',
      a: n.DR3.slice(4, 8),
      b: n.DR4.slice(4, 8),
      s: n.ALU_S,
      m: n.ALU_M,
      cn: n.CARRY_H_MID,
      f: n.FH.slice(4, 8) as number[],
      cn4: n.CARRY_H_N,
    })

    // Input latches: 74LS273 ×4.
    create74LS273(sim, { ref: 'U29', d: n.BUS, q: n.DR1, clk: n.CLK_DR1, clrN: n.CLR_N, note: 'DR1 锁存器（低 8 位 A 输入）' })
    create74LS273(sim, { ref: 'U30', d: n.BUS, q: n.DR2, clk: n.CLK_DR2, clrN: n.CLR_N, note: 'DR2 锁存器（低 8 位 B 输入）' })
    create74LS273(sim, { ref: "U29'", d: n.BUS, q: n.DR3, clk: n.CLK_DR3, clrN: n.CLR_N, note: 'DR3 锁存器（高 8 位 A 输入）' })
    create74LS273(sim, { ref: "U30'", d: n.BUS, q: n.DR4, clk: n.CLK_DR4, clrN: n.CLR_N, note: 'DR4 锁存器（高 8 位 B 输入）' })

    // ALU output transceivers: U33 (low) and U33' (high).
    create74LS245(sim, {
      ref: 'U33',
      a: n.FL,
      b: n.BUS,
      dir: VCC,
      oeN: n.E.ALUB_OE_N,
      note: '低 8 位 ALU 输出三态门（ALUB=0 时驱动内部总线 BUSD0–7）',
    })
    create74LS245(sim, {
      ref: "U33'",
      a: n.FH,
      b: n.HBUS,
      dir: VCC,
      oeN: n.E.ALUB_OE_N,
      note: '高 8 位 ALU 输出三态门（驱动 KBUS / LZD8–15）',
    })

    // Data switch input buffer U51: KD7..0 → BUS when SWB=0.
    create74LS245(sim, {
      ref: 'U51',
      a: n.KD,
      b: n.BUS,
      dir: VCC,
      oeN: n.E.SWB_OE_N,
      note: '数据开关输入三态门（SWB=0 时 KD 开关量上总线）',
    })

    // Shift register U34 (74LS299) + bus driver U35 (74LS245).
    create74LS299(sim, {
      ref: 'U34',
      d: n.BUS,
      q: n.SRQ,
      s0: n.SR_S0,
      s1: n.SR_S1,
      ds0: n.SR_DS0,
      ds7: n.SR_DS7,
      clk: n.T[3],
      clrN: n.CLR_N,
    })
    create74LS245(sim, {
      ref: 'U35',
      a: n.SRQ,
      b: n.BUS,
      dir: VCC,
      oeN: n.E.SR_OE_N,
      note: '移位寄存器输出三态门（299B=0 且 JA4 接通时驱动总线）',
    })

    // Address register U37.
    create74LS273(sim, {
      ref: 'U37',
      d: n.BUS,
      q: n.AR,
      clk: n.CLK_LDAR,
      clrN: n.CLR_N,
      note: '地址寄存器 AR（手动实验用 T3 上升沿锁存，微程序用 T4）',
    })

    // Instruction register, register file U41–U43 and output latch.
    create74LS273(sim, { ref: 'U20', d: n.BUS, q: n.IR, clk: n.CLK_IR, clrN: n.CLR_N, note: '指令寄存器 IR' })
    const registers = [
      { stored: n.R0, clk: n.CLK_LDR0, oeN: n.R0_BUF_OE_N },
      { stored: n.R1, clk: n.CLK_LDR1, oeN: n.R1_BUF_OE_N },
      { stored: n.R2, clk: n.CLK_LDR2, oeN: n.R2_BUF_OE_N },
    ]
    registers.forEach((register, i) => {
      create74LS374(sim, {
        ...register,
        ref: `U${41 + i}`,
        d: n.BUS,
        q: n.BUS,
        resetN: n.CLR_N,
        note: `工作寄存器 R${i}（LDR${i} 上升沿装入，R${i}B 低有效三态输出）`,
      })
    })
    create74LS273(sim, {
      ref: 'U53',
      d: n.BUS,
      q: n.OUT,
      clk: n.CLK_LOAD,
      clrN: n.CLR_N,
      note: '输出锁存器（LOAD 有效时锁存总线数据并驱动两位数码管）',
    })

    // PC: two 74LS161 counters plus the U40 bus transceiver.
    create74LS161(sim, {
      ref: 'U38',
      clk: n.T[3],
      clrN: n.CLR_N,
      loadN: n.PC_LD_N,
      enp: n.E.PCINC,
      ent: n.E.PCINC,
      d: n.BUS.slice(0, 4),
      q: n.PC.slice(0, 4),
      rco: n.RCO_LOW,
      note: '程序计数器 PC 低 4 位',
    })
    create74LS161(sim, {
      ref: 'U39',
      clk: n.T[3],
      clrN: n.CLR_N,
      loadN: n.PC_LD_N,
      enp: n.E.PCINC,
      ent: n.PC_INC_HIGH,
      d: n.BUS.slice(4, 8),
      q: n.PC.slice(4, 8),
      rco: n.RCO_HIGH,
      note: '程序计数器 PC 高 4 位',
    })
    create74LS245(sim, {
      ref: 'U40',
      a: n.PC,
      b: n.BUS,
      dir: VCC,
      oeN: n.PC_BUF_OE_N,
      note: 'PC 输出三态门（微指令 B 字段 PC→BUS）',
    })

    // Carry and zero flip-flops.
    create74LS74(sim, {
      ref: 'UN5B',
      d: n.CY_D,
      q: n.CY_Q,
      clk: n.CLK_CY,
      clrN: n.CLR_N,
      note: '进位标志 CY（T4 锁存 ALU 进位或 299 移出位）',
    })
    create74LS74(sim, {
      ref: 'UN5A',
      d: n.ZI_D,
      q: n.ZI_Q,
      clk: n.CLK_ZI,
      clrN: n.CLR_N,
      note: '零标志 ZI（AR 有效时在 T4 锁存判零结果）',
    })
  }

  private buildMemoryAndSequencer() {
    const sim = this.sim
    const n = this.n

    this.sram = createSRAM6264(sim, {
      ref: 'U52',
      a: n.AR,
      d: n.BUS,
      csN: n.RAM_CS_N,
      oeN: n.RAM_OE_N,
      weN: n.RAM_WE_N,
      note: '主存储器 6264（A0–A7 → 256 字节；/WE 上升沿写入，/CS 低且 /WE 高时读出）',
    })

    // Control store: 3 × 28C16 EEPROM → 24-bit microinstruction bus.
    this.eproms = [0, 1, 2].map((i) =>
      create28C16(sim, {
        ref: `U${17 + i}`,
        a: n.ROM_A,
        d: n.ROM_D.slice(i * 8, i * 8 + 8),
        oeN: n.ROM_OE_N,
        note: `控制存储器 28C16 #${i + 1}（输出微指令位 ${i * 8}–${i * 8 + 7}）`,
      }),
    )

    // Microinstruction register: 3 × 74LS273 (U23, U24, U28).
    create74LS273(sim, { ref: 'U23', d: n.ROM_D.slice(0, 8), q: n.MIR.slice(0, 8), clk: n.CLK_MIR, clrN: n.CLR_N, note: '微命令寄存器低 8 位' })
    create74LS273(sim, { ref: 'U24', d: n.ROM_D.slice(8, 16), q: n.MIR.slice(8, 16), clk: n.CLK_MIR, clrN: n.CLR_N, note: '微命令寄存器中 8 位' })
    create74LS273(sim, { ref: 'U28', d: n.ROM_D.slice(16, 24), q: n.MIR.slice(16, 24), clk: n.CLK_MIR, clrN: n.CLR_N, note: '微命令寄存器高 8 位' })

    // Microaddress register: 6 × 74LS74 (U14–U16, two halves each).
    for (let bit = 0; bit < 6; bit++) {
      const chip = 14 + (bit >> 1)
      const half = bit % 2 === 0 ? 'A' : 'B'
      create74LS74(sim, {
        ref: `U${chip}${half}`,
        d: n.NEXT_UPC[bit],
        q: n.UPC[bit],
        clk: n.CLK_UPC,
        clrN: n.CLR_N,
        note: `微地址寄存器 µPC bit${bit}（T4 上升沿打入后续微地址）`,
      })
    }
  }

  private buildGlue() {
    const sim = this.sim
    const n = this.n

    // A / B / C field decoders (GAL16V8-equivalent AND-array decoders).
    createDecoder(sim, {
      ref: 'U25',
      kind: 'GAL16V8',
      inputs: [n.MIR[12], n.MIR[13], n.MIR[14]],
      outputs: n.A_DEC,
      note: 'A 字段：001 LDRi，010 LDDR1，011 LDDR2，100 LDIR，101 LDAD，110 LDAR。重建版 001/101 选 R0/输出锁存器。',
    })
    createDecoder(sim, {
      ref: 'U26',
      kind: 'GAL16V8',
      inputs: [n.MIR[9], n.MIR[10], n.MIR[11]],
      outputs: n.B_DEC,
      note: 'B 字段：001 RS，010 RD，011 RI，100 299，101 ALU，110 PC。重建版 000/001/111 选 RAM/R0/KD。',
    })
    createDecoder(sim, {
      ref: 'U27',
      kind: 'GAL16V8',
      inputs: [n.MIR[6], n.MIR[7], n.MIR[8]],
      outputs: n.C_DEC,
      note: 'C 字段：001–100 P(1)–P(4)，101 AR，110 LDPC。重建版 110/111 选 PC+1/PC←BUS。',
    })

    // Two 74LS155 sections decode the register pairs in IR. The fourth
    // output is unwired, so register number 3 neither loads nor drives.
    {
      const key = sim.driverKey()
      const loads = [n.E.LDR0, n.E.LDR1, n.E.LDR2]
      const enables = [n.R0_BUF_OE_N, n.R1_BUF_OE_N, n.R2_BUF_OE_N]
      const inputs = {
        MICRO: n.CFG_MICRO,
        PROGRUN: n.CFG_PROGRUN,
        DVCC: n.CFG_DVCC,
        LDRI: n.A_DEC[1],
        RS: n.B_DEC[1],
        RD: n.B_DEC[2],
        RI: n.B_DEC[3],
        IR0: n.IR[0], IR1: n.IR[1], IR2: n.IR[2], IR3: n.IR[3],
      }
      const dev = sim.addDevice({
        name: 'UN1/UN2 74LS155 工作寄存器译码',
        ref: 'UN1',
        kind: '74LS155',
        delay: 14,
        note: 'IR3–2 选源寄存器 RS，IR1–0 选目的寄存器 RD 和写入端 LDRi，RI 固定选 R2。',
        eval: (s) => {
          const active = andGate(s.level(n.CFG_MICRO), s.level(n.CFG_PROGRUN))
          const dvcc = s.level(n.CFG_DVCC) === L1
          const match = (offset: number, index: number) => {
            const lo = s.level(n.IR[offset])
            const hi = s.level(n.IR[offset + 1])
            return andGate(index & 1 ? lo : inv(lo), index & 2 ? hi : inv(hi))
          }
          for (let i = 0; i < 3; i++) {
            const r0 = i === 0 ? L1 : L0
            const rd = dvcc ? match(0, i) : r0
            const rs = dvcc ? match(2, i) : r0
            const read = orGate(
              andGate(s.level(n.B_DEC[1]), rs),
              dvcc ? andGate(s.level(n.B_DEC[2]), rd) : L0,
              dvcc && i === 2 ? s.level(n.B_DEC[3]) : L0,
            )
            s.drive(loads[i], key, andGate(active, s.level(n.A_DEC[1]), rd))
            s.drive(enables[i], key, inv(andGate(active, read)))
          }
        },
      })
      sim.pins(dev, {
        ...inputs,
        LDR0: loads[0], LDR1: loads[1], LDR2: loads[2],
        R0B: enables[0], R1B: enables[1], R2B: enables[2],
      }, Object.keys(inputs))
    }

    // In the manual's circuit the conditional preset lines can set bits
    // of the next address, preserving the ROM-selected dispatch page.
    {
      const key = sim.driverKey()
      const pins = {
        DVCC: n.CFG_DVCC,
        C1: n.C_DEC[1],
        C2: n.C_DEC[2],
        C3: n.C_DEC[3],
        C4: n.C_DEC[4],
        UA0: n.MIR[0],
        UA1: n.MIR[1],
        UA2: n.MIR[2],
        UA3: n.MIR[3],
        UA4: n.MIR[4],
        UA5: n.MIR[5],
        IR2: n.IR[2],
        IR3: n.IR[3],
        IR4: n.IR[4],
        IR5: n.IR[5],
        IR6: n.IR[6],
        IR7: n.IR[7],
        SWC: n.SWC,
        SWA: n.SWA,
        CY: n.CY_Q,
        ZI: n.ZI_Q,
        NEXT0: n.NEXT_UPC[0],
        NEXT1: n.NEXT_UPC[1],
        NEXT2: n.NEXT_UPC[2],
        NEXT3: n.NEXT_UPC[3],
        NEXT4: n.NEXT_UPC[4],
        NEXT5: n.NEXT_UPC[5],
      }
      const dev = sim.addDevice({
        name: 'U30G GAL 微地址形成',
        ref: 'U30G',
        kind: 'GAL16V8',
        delay: 16,
        note: 'P(1) IR7–4、P(2) IR3–2、P(3) CY 或 ZI、P(4) SWC/SWA 强置 UA。重建版 P(1)、P(4) 选固定入口。',
        eval: (s) => {
          const c1 = s.level(n.C_DEC[1])
          const c4 = s.level(n.C_DEC[4])
          if (s.level(n.CFG_DVCC) === L1) {
            const c2 = s.level(n.C_DEC[2])
            const c3 = s.level(n.C_DEC[3])
            const branch = orGate(s.level(n.CY_Q), s.level(n.ZI_Q))
            for (let i = 0; i < 6; i++) {
              const next = orGate(
                s.level(n.MIR[i]),
                i < 4 ? andGate(c1, s.level(n.IR[i + 4])) : L0,
                i < 2 ? andGate(c2, s.level(n.IR[i + 2])) : L0,
                i === 4 ? andGate(c3, branch) : L0,
                i < 2 ? andGate(c4, s.level(i === 0 ? n.SWA : n.SWC)) : L0,
              )
              s.drive(n.NEXT_UPC[i], key, next)
            }
            return
          }
          if (c1 === L1) {
            const irBits = [n.IR[4], n.IR[5], n.IR[6], n.IR[7]].map((x) => s.level(x))
            if (irBits.every((l) => l === L0 || l === L1)) {
              const high = (irBits[0] === L1 ? 1 : 0) | (irBits[1] === L1 ? 2 : 0) | (irBits[2] === L1 ? 4 : 0) | (irBits[3] === L1 ? 8 : 0)
              const target = p1Target(high << 4)
              for (let i = 0; i < 6; i++) s.drive(n.NEXT_UPC[i], key, target & (1 << i) ? L1 : L0)
            } else {
              for (let i = 0; i < 6; i++) s.drive(n.NEXT_UPC[i], key, LX)
            }
          } else if (c4 === L1) {
            const swc = s.level(n.SWC) === L1 ? 1 : 0
            const swa = s.level(n.SWA) === L1 ? 1 : 0
            const target = p4Target(swc, swa)
            for (let i = 0; i < 6; i++) s.drive(n.NEXT_UPC[i], key, target & (1 << i) ? L1 : L0)
          } else {
            for (let i = 0; i < 6; i++) s.drive(n.NEXT_UPC[i], key, s.level(n.MIR[i]))
          }
        },
      })
      sim.pins(dev, pins, Object.keys(pins).filter((name) => !name.startsWith('NEXT')))
    }

    // ROM address mux: in run mode µPC drives EEPROM A0–A5, in read/write UA switches do.
    {
      const key = sim.driverKey()
      const pins: Record<string, number> = {
        SEL: n.CFG_PROGRUN,
        ...Object.fromEntries(n.UPC.map((net, i) => [`A_UPC${i}`, net])),
        ...Object.fromEntries(n.UA.map((net, i) => [`A_UA${i}`, net])),
        ...Object.fromEntries(n.ROM_A.map((net, i) => [`Y${i}`, net])),
      }
      const dev = sim.addDevice({
        name: 'U31M 74LS157 ROM 地址切换',
        ref: 'U31M',
        kind: '74LS157',
        delay: 12,
        note: '三片 74LS157：运行程序时选 µPC，读/写微程序时选 UA5–UA0 开关',
        eval: (s) => {
          const sel = s.level(n.CFG_PROGRUN) === L1
          for (let i = 0; i < 6; i++) s.drive(n.ROM_A[i], key, s.level(sel ? n.UPC[i] : n.UA[i]))
        },
      })
      sim.pins(dev, pins, ['SEL', ...n.UPC.map((_, i) => `A_UPC${i}`), ...n.UA.map((_, i) => `A_UA${i}`)])
    }

    // The shared S1/S0 and M wires select the 299's mode and feedback path.
    {
      const key = sim.driverKey()
      const pins = {
        S1: n.UA[3],
        S0: n.UA[2],
        M: n.UA[1],
        MICRO: n.CFG_MICRO,
        DVCC: n.CFG_DVCC,
        PROGRUN: n.CFG_PROGRUN,
        MS1: n.MIR[21],
        MS0: n.MIR[20],
        MM: n.MIR[19],
        B4: n.B_DEC[4],
        CY: n.CY_Q,
        Q0: n.SRQ[0],
        Q7: n.SRQ[7],
        CY_EN: n.SR_CY_EN,
        CY_D: n.SR_CY_D,
        CORE_S0: n.SR_S0,
        CORE_S1: n.SR_S1,
        DS0: n.SR_DS0,
        DS7: n.SR_DS7,
      }
      const dev = sim.addDevice({
        name: 'U36 74LS32/08 移位控制',
        ref: 'U36',
        kind: '74LS32',
        delay: 12,
        note: '指导书微控：11 并行置数，01 左循环，10 右循环，M=1 经 CY。手控：01 移位，10 循环，M 选方向。',
        eval: (s) => {
          const micro = s.level(n.CFG_MICRO) === L1
          const dvcc = micro && s.level(n.CFG_DVCC) === L1
          const active = !micro || s.level(n.CFG_PROGRUN) === L1
          const s1 = active && s.level(dvcc ? n.MIR[21] : n.UA[3]) === L1
          const s0 = active && s.level(dvcc ? n.MIR[20] : n.UA[2]) === L1
          const m = s.level(dvcc ? n.MIR[19] : n.UA[1]) === L1
          let coreS1: Level = L0
          let coreS0: Level = L0
          let ds0: Level = L0
          let ds7: Level = L0
          let carryEnable: Level = L0
          let outgoing: Level = L0
          if (s1 && s0) {
            coreS1 = L1
            coreS0 = L1
          } else if (dvcc && (s1 || s0) && s.level(n.B_DEC[4]) === L1) {
            coreS1 = s1 ? L1 : L0
            coreS0 = s0 ? L1 : L0
            outgoing = s.level(s0 ? n.SRQ[7] : n.SRQ[0])
            carryEnable = m ? L1 : L0
            const incoming = m ? s.level(n.CY_Q) : outgoing
            if (s0) ds0 = incoming
            else ds7 = incoming
          } else if (!dvcc && (s1 || s0)) {
            coreS1 = m ? L1 : L0
            coreS0 = m ? L0 : L1
            if (s1 && m) ds7 = s.level(n.SRQ[0])
            if (s1 && !m) ds0 = s.level(n.SRQ[7])
          }
          s.drive(n.SR_CY_EN, key, carryEnable)
          s.drive(n.SR_CY_D, key, outgoing)
          s.drive(n.SR_S1, key, coreS1)
          s.drive(n.SR_S0, key, coreS0)
          s.drive(n.SR_DS0, key, ds0)
          s.drive(n.SR_DS7, key, ds7)
        },
      })
      sim.pins(dev, pins, ['S1', 'S0', 'M', 'MICRO', 'DVCC', 'PROGRUN', 'MS1', 'MS0', 'MM', 'B4', 'CY', 'Q0', 'Q7'])
    }

    // Only the legacy decoder uses the external device bits as an ALU mux.
    {
      const key = sim.driverKey()
      const pins: Record<string, number> = {
        SEL1: n.MIR[16],
        SEL0: n.MIR[15],
        DVCC: n.CFG_DVCC,
        MICRO: n.CFG_MICRO,
        ...Object.fromEntries(n.DR1.map((net, i) => [`DR1_${i}`, net])),
        ...Object.fromEntries(n.R0.map((net, i) => [`R0_${i}`, net])),
        ...Object.fromEntries(n.R1.map((net, i) => [`R1_${i}`, net])),
        ...Object.fromEntries(n.R2.map((net, i) => [`R2_${i}`, net])),
        ...Object.fromEntries(n.ALU_A.map((net, i) => [`Y${i}`, net])),
      }
      const dev = sim.addDevice({
        name: 'U32M 74LS157 ALU A 选择',
        ref: 'U32M',
        kind: '74LS157',
        delay: 12,
        note: 'ALU 的 A、B 输入为 DR1、DR2。重建版微控用 B1B0 选择 A 输入 DR1/R0/R1/R2。',
        eval: (s) => {
          const legacy = s.level(n.CFG_MICRO) === L1 && s.level(n.CFG_DVCC) === L0
          const b1 = legacy ? s.level(n.MIR[16]) : L0
          const b0 = legacy ? s.level(n.MIR[15]) : L0
          if ((b1 !== L0 && b1 !== L1) || (b0 !== L0 && b0 !== L1)) {
            for (let i = 0; i < 8; i++) s.drive(n.ALU_A[i], key, LX)
            return
          }
          const sel = (b1 === L1 ? 2 : 0) | (b0 === L1 ? 1 : 0)
          const src = sel === 0 ? n.DR1 : sel === 1 ? n.R0 : sel === 2 ? n.R1 : n.R2
          for (let i = 0; i < 8; i++) s.drive(n.ALU_A[i], key, s.level(src[i]))
        },
      })
      sim.pins(dev, pins, Object.keys(pins).filter((name) => !name.startsWith('Y')))
    }

    // JA6 manual/microcontrol mux bank (74LS157 quad muxes, modeled as one logic block).
    {
      const key = sim.driverKey()
      const pins: Record<string, number> = {
        MICRO: n.CFG_MICRO,
        PROGRUN: n.CFG_PROGRUN,
        DVCC: n.CFG_DVCC,
        UA0: n.UA[0],
        ...Object.fromEntries(MAIN_SWITCHES.map((sw) => [`SW_${sw}`, n.SW[sw]])),
        SW_LDDR3: n.SW_LDDR3,
        SW_LDDR4: n.SW_LDDR4,
        A2: n.A_DEC[2],
        A3: n.A_DEC[3],
        A4: n.A_DEC[4],
        A5: n.A_DEC[5],
        A6: n.A_DEC[6],
        B0: n.B_DEC[0],
        B4: n.B_DEC[4],
        B5: n.B_DEC[5],
        B7: n.B_DEC[7],
        C5: n.C_DEC[5],
        C6: n.C_DEC[6],
        C7: n.C_DEC[7],
        M_B0: n.MIR[15],
        M_B1: n.MIR[16],
        M_WE: n.MIR[17],
        M_CN: n.MIR[18],
        M_S0: n.MIR[20],
        M_S1: n.MIR[21],
        JA4: n.CFG_JA4,
        ...Object.fromEntries(MUX_KEYS.map((k) => [`OUT_${k}`, n.E[k]])),
      }
      const inputNames = Object.keys(pins).filter((k) => !k.startsWith('OUT_'))
      const dev = sim.addDevice({
        name: 'U63/U64 74LS157 手动/微控切换',
        ref: 'U63',
        kind: '74LS157',
        delay: 14,
        note: 'JA6 手控/微控选择与三态门使能门电路组（LDDR1/2、ALUB、SWB、LDAR、LOAD、LDIR、LDPC、299B、CE、WE、AR 等）',
        eval: (s) => {
          const micro = s.level(n.CFG_MICRO) === L1
          const microRun = micro && s.level(n.CFG_PROGRUN) === L1
          const L = (net: number) => s.level(net)
          const is1 = (net: number) => (L(net) === L1 ? L1 : L0)
          const out: Partial<Record<EffectiveKey, Level>> = {}
          if (micro) {
            if (!microRun) {
              for (const k of MUX_KEYS) out[k] = L0
              out.ALUB_OE_N = L1
              out.SWB_OE_N = L1
              out.SR_OE_N = L1
              out.CE = L1
              out.EXT_OE_N = L1
            } else {
              out.LDDR1 = is1(n.A_DEC[2])
              out.LDDR2 = is1(n.A_DEC[3])
              out.LDDR3 = L0
              out.LDDR4 = L0
              out.LDAR = is1(n.A_DEC[6])
              out.LDIR = is1(n.A_DEC[4])
              out.ALUB_OE_N = inv(is1(n.B_DEC[5]))
              const we = is1(n.MIR[17])
              out.WE = we
              out.AR_EN = is1(n.C_DEC[5])
              out.CN_SIG = is1(n.MIR[18])
              out.EXT_OE_N = L1
              if (L(n.CFG_DVCC) === L1) {
                const b0 = L(n.MIR[15])
                const b1 = L(n.MIR[16])
                const loadAddress = is1(n.A_DEC[5])
                const ldpc = is1(n.C_DEC[6])
                const parallel = andGate(L(n.MIR[21]), L(n.MIR[20]))
                out.SWB_OE_N = orGate(b1, b0, we)
                out.CE = orGate(b1, inv(b0))
                out.LOAD = andGate(b1, inv(b0), we)
                out.PCLOAD = andGate(ldpc, loadAddress)
                out.PCINC = andGate(ldpc, inv(loadAddress))
                out.SR_OE_N = orGate(inv(is1(n.B_DEC[4])), parallel)
                // 扩展区端口读：B1B0=10、WE=0 时由外设驱动内部总线（实验十至十三、十六）
                const extRead =
                  this.extensions.chip !== 'none' &&
                  this.extensions.chip !== '7132' &&
                  this.extensions.chip !== 'epm240' &&
                  b1 === L1 &&
                  b0 === L0 &&
                  we === 0
                out.EXT_OE_N = extRead ? L0 : L1
              } else {
                out.LOAD = is1(n.A_DEC[5])
                out.PCINC = is1(n.C_DEC[6])
                out.PCLOAD = is1(n.C_DEC[7])
                out.SWB_OE_N = inv(is1(n.B_DEC[7]))
                out.SR_OE_N = inv(is1(n.B_DEC[4]))
                out.CE = inv(orGate(is1(n.B_DEC[0]), we))
              }
            }
          } else {
            out.LDDR1 = is1(n.SW.LDDR1)
            out.LDDR2 = is1(n.SW.LDDR2)
            out.LDDR3 = is1(n.SW_LDDR3)
            out.LDDR4 = is1(n.SW_LDDR4)
            out.LDAR = is1(n.SW.LDAR)
            out.LDIR = L0
            out.LOAD = is1(n.SW.LOAD)
            out.PCINC = L0
            out.PCLOAD = L0
            out.ALUB_OE_N = is1(n.SW.ALUB)
            out.SWB_OE_N = is1(n.SW.SWB)
            // 74LS299 输出三态门：299B=0 且 JA4 接通时使能
            const srEnable = andGate(inv(is1(n.SW['299B'])), is1(n.CFG_JA4))
            out.SR_OE_N = inv(srEnable)
            out.WE = is1(n.SW.WE)
            out.CE = is1(n.SW.CE)
            out.AR_EN = inv(is1(n.SW.AR))
            out.CN_SIG = is1(n.UA[0])
            out.EXT_OE_N = L1
          }
          for (const k of MUX_KEYS) s.drive(n.E[k], key, out[k] ?? L0)
        },
      })
      sim.pins(dev, pins, inputNames)
    }

    // ALU function select mux: manual UA switches or microinstruction direct bits.
    {
      const key = sim.driverKey()
      const pins: Record<string, number> = {
        MICRO: n.CFG_MICRO,
        UA5: n.UA[5],
        UA4: n.UA[4],
        UA3: n.UA[3],
        UA2: n.UA[2],
        UA1: n.UA[1],
        MIR23: n.MIR[23],
        MIR22: n.MIR[22],
        MIR21: n.MIR[21],
        MIR20: n.MIR[20],
        MIR19: n.MIR[19],
        S3: n.ALU_S[3],
        S2: n.ALU_S[2],
        S1: n.ALU_S[1],
        S0: n.ALU_S[0],
        M: n.ALU_M,
      }
      const dev = sim.addDevice({
        name: 'U65 74LS157 ALU 功能切换',
        ref: 'U65',
        kind: '74LS157',
        delay: 12,
        note: '手控时 UA5–UA2=S3–S0、UA1=M、UA0=CN；微控时取微指令 S3–S0/M/CN 位',
        eval: (s) => {
          const micro = s.level(n.CFG_MICRO) === L1
          const pick = (sw: number, mir: number) => s.level(micro ? mir : sw)
          s.drive(n.ALU_S[3], key, pick(n.UA[5], n.MIR[23]))
          s.drive(n.ALU_S[2], key, pick(n.UA[4], n.MIR[22]))
          s.drive(n.ALU_S[1], key, pick(n.UA[3], n.MIR[21]))
          s.drive(n.ALU_S[0], key, pick(n.UA[2], n.MIR[20]))
          s.drive(n.ALU_M, key, pick(n.UA[1], n.MIR[19]))
        },
      })
      sim.pins(dev, pins, Object.keys(pins))
    }

    // Carry feedback + latch glue.
    {
      const key = sim.driverKey()
      const pins: Record<string, number> = {
        CN_SIG: n.E.CN_SIG,
        AR_EN: n.E.AR_EN,
        MICRO: n.CFG_MICRO,
        DVCC: n.CFG_DVCC,
        SR_CY_EN: n.SR_CY_EN,
        SR_CY_D: n.SR_CY_D,
        CY_Q: n.CY_Q,
        T4: n.T[3],
        CARRY_L_N: n.CARRY_L_N,
        CARRY_H_N: n.CARRY_H_N,
        CARRY_HIGH: n.CFG_CARRYHIGH,
        CN_ALU: n.ALU_CN,
        CY_D: n.CY_D,
        ZI_D: n.ZI_D,
        CLK_CY: n.CLK_CY,
        CLK_ZI: n.CLK_ZI,
        ...Object.fromEntries(n.BUS.map((net, i) => [`BUS${i}`, net])),
        ...Object.fromEntries(n.FL.map((net, i) => [`F${i}`, net])),
      }
      const dev = sim.addDevice({
        name: 'U66 74LS32/08/04 进位与标志逻辑',
        ref: 'U66',
        kind: '74LS32',
        delay: 14,
        note: 'CN_ALU = CN·(/AR_EN + /CY)：AR=0 时 CY 反馈进 ALU；同时产生 CY/ZI 的 D 与 T4 时钟门控',
        eval: (s) => {
          const cnSig = s.level(n.E.CN_SIG)
          const arEn = s.level(n.E.AR_EN)
          const cy = s.level(n.CY_Q)
          const allow = orGate(inv(arEn), inv(cy))
          s.drive(n.ALU_CN, key, andGate(cnSig, allow))
          const dvcc = s.level(n.CFG_MICRO) === L1 && s.level(n.CFG_DVCC) === L1
          const carryHigh = !dvcc && s.level(n.CFG_CARRYHIGH) === L1
          const aluCarry = inv(s.level(carryHigh ? n.CARRY_H_N : n.CARRY_L_N))
          const shiftCarry = s.level(n.SR_CY_EN)
          s.drive(n.CY_D, key, shiftCarry === L1 ? s.level(n.SR_CY_D) : aluCarry)
          let allZero: Level = L1
          for (const bit of dvcc ? n.FL : n.BUS) allZero = andGate(allZero, inv(s.level(bit)))
          s.drive(n.ZI_D, key, allZero)
          const t4 = s.level(n.T[3])
          s.drive(n.CLK_CY, key, andGate(t4, orGate(arEn, shiftCarry)))
          s.drive(n.CLK_ZI, key, andGate(t4, arEn, inv(shiftCarry)))
        },
      })
      sim.pins(dev, pins, Object.keys(pins).filter((k) => !['CN_ALU', 'CY_D', 'ZI_D', 'CLK_CY', 'CLK_ZI'].includes(k)))
    }

    // Clock/reset/write-strobe gate array.
    {
      const key = sim.driverKey()
      const pins: Record<string, number> = {
        T2: n.T[1],
        T3: n.T[2],
        T4: n.T[3],
        MICRO: n.CFG_MICRO,
        PROGRUN: n.CFG_PROGRUN,
        PROGRD: n.CFG_PROGRD,
        RCO_LOW: n.RCO_LOW,
        B_DEC6: n.B_DEC[6],
        ...Object.fromEntries(EFFECTIVE_KEYS.map((k) => [`IN_${k}`, n.E[k]])),
        CLK_DR1: n.CLK_DR1,
        CLK_DR2: n.CLK_DR2,
        CLK_DR3: n.CLK_DR3,
        CLK_DR4: n.CLK_DR4,
        CLK_LDR0: n.CLK_LDR0,
        CLK_LDR1: n.CLK_LDR1,
        CLK_LDR2: n.CLK_LDR2,
        CLK_LDAR: n.CLK_LDAR,
        CLK_IR: n.CLK_IR,
        CLK_LOAD: n.CLK_LOAD,
        CLK_MIR: n.CLK_MIR,
        CLK_UPC_EARLY: n.CLK_UPC_EARLY,
        T_MEM: n.T_MEM,
        T_AR: n.T_AR,
        WR_PULSE: n.WR_PULSE,
        RAM_CS_N: n.RAM_CS_N,
        RAM_OE_N: n.RAM_OE_N,
        RAM_WE_N: n.RAM_WE_N,
        ROM_OE_N: n.ROM_OE_N,
        PC_LD_N: n.PC_LD_N,
        PC_INC_HIGH: n.PC_INC_HIGH,
        PC_BUF_OE_N: n.PC_BUF_OE_N,
      }
      const inputNames = Object.keys(pins).filter(
        (k) =>
          k.startsWith('IN_') ||
          ['T2', 'T3', 'T4', 'MICRO', 'PROGRUN', 'PROGRD', 'RCO_LOW', 'B_DEC6'].includes(k),
      )
      const dev = sim.addDevice({
        name: 'U67 74LS08/32 时钟与门控组',
        ref: 'U67',
        kind: '74LS08',
        delay: 12,
        note: 'T4/LDDR 与门产生各寄存器 CLK；T3/T4 与 WE 产生 RAM /WE 写脉冲；PC 计数级联使能；MIR/µPC 时钟门控',
        eval: (s) => {
          const micro = s.level(n.CFG_MICRO) === L1
          const t2 = s.level(n.T[1])
          const t3 = s.level(n.T[2])
          const t4 = s.level(n.T[3])
          const E = (k: EffectiveKey) => s.level(n.E[k])
          const memT = micro ? t4 : t3
          s.drive(n.CLK_DR1, key, andGate(t4, E('LDDR1')))
          s.drive(n.CLK_DR2, key, andGate(t4, E('LDDR2')))
          s.drive(n.CLK_DR3, key, andGate(t4, E('LDDR3')))
          s.drive(n.CLK_DR4, key, andGate(t4, E('LDDR4')))
          s.drive(n.CLK_LDR0, key, andGate(t4, E('LDR0')))
          s.drive(n.CLK_LDR1, key, andGate(t4, E('LDR1')))
          s.drive(n.CLK_LDR2, key, andGate(t4, E('LDR2')))
          s.drive(n.CLK_LDAR, key, andGate(memT, E('LDAR')))
          s.drive(n.CLK_IR, key, andGate(t4, E('LDIR')))
          s.drive(n.CLK_LOAD, key, andGate(t4, E('LOAD')))
          s.drive(n.T_MEM, key, memT)
          s.drive(n.T_AR, key, memT)
          const wr = andGate(E('WE'), memT)
          s.drive(n.WR_PULSE, key, wr)
          s.drive(n.RAM_WE_N, key, inv(wr))
          s.drive(n.RAM_CS_N, key, E('CE'))
          // Release the bus for the entire write cycle, including setup/hold
          // on either side of the shorter active-low write strobe.
          s.drive(n.RAM_OE_N, key, E('WE'))
          s.drive(n.ROM_OE_N, key, L0)
          s.drive(n.PC_LD_N, key, inv(E('PCLOAD')))
          s.drive(n.PC_INC_HIGH, key, andGate(E('PCINC'), s.level(n.RCO_LOW)))
          s.drive(n.CLK_MIR, key, andGate(t2, orGate(s.level(n.CFG_PROGRUN), s.level(n.CFG_PROGRD))))
          s.drive(n.CLK_UPC_EARLY, key, andGate(t4, s.level(n.CFG_PROGRUN)))
          const pcRead = andGate(s.level(n.CFG_MICRO), s.level(n.CFG_PROGRUN), s.level(n.B_DEC[6]))
          s.drive(n.PC_BUF_OE_N, key, inv(pcRead))
        },
      })
      sim.pins(dev, pins, inputNames)
    }

    // µPC clock is delayed through two inverter stages (T4 → 74LS04 ×2) so
    // that IR and the P(1) branch PLA settle before the microaddress register
    // clocks. Real DVCC boards shape T4 into a later "force" pulse for this.
    {
      const key = sim.driverKey()
      const dev = sim.addDevice({
        name: 'U68A/B 74LS04 µPC 时钟整形',
        ref: 'U68',
        kind: '74LS04',
        delay: 40,
        note: '两级反相缓冲：T4 后约 40 ns 产生 µPC 时钟上升沿，保证 IR 已更新、P(1) 转移地址已建立',
        eval: (s) => {
          s.drive(n.CLK_UPC, key, s.level(n.CLK_UPC_EARLY))
        },
      })
      sim.pins(dev, { IN: n.CLK_UPC_EARLY, OUT: n.CLK_UPC }, ['IN'])
    }

    // 扩展区读数据缓冲（8255/8253/ADC0809/DAC0832/8212）：E_EXT_OE_N 低有效
    {
      const key = sim.driverKey()
      const pins: Record<string, number> = {
        OE_N: n.E.EXT_OE_N,
        ...Object.fromEntries(n.AR.map((net, i) => [`AR${i}`, net])),
        ...Object.fromEntries(n.KD.map((net, i) => [`KD${i}`, net])),
        ...Object.fromEntries(n.BUS.map((net, i) => [`BUS${i}`, net])),
      }
      const dev = sim.addDevice({
        name: 'U70 74LS245 扩展口读数据缓冲',
        ref: 'U70',
        kind: '74LS245',
        delay: 20,
        note: '扩展区外设读数据经 BUS1 上内部总线；/OE=E_EXT_OE_N，端口地址取 AR（A0–A1 来自 KZ，片选由 JP1 短路片选择）',
        eval: (s) => {
          if (s.level(n.E.EXT_OE_N) !== L0) {
            for (let i = 0; i < 8; i++) s.drive(n.BUS[i], key, LZ)
            return
          }
          let ar = 0
          let kd = 0
          for (let i = 0; i < 8; i++) {
            if (s.level(n.AR[i]) === L1) ar |= 1 << i
            if (s.level(n.KD[i]) === L1) kd |= 1 << i
          }
          const v = this.extensions.readPort(ar, kd)
          for (let i = 0; i < 8; i++) s.drive(n.BUS[i], key, v & (1 << i) ? L1 : L0)
        },
      })
      sim.pins(dev, pins, ['OE_N', ...n.AR.map((_, i) => `AR${i}`), ...n.KD.map((_, i) => `KD${i}`)])
    }
  }

  /* ---------------------------------------------------------------- */
  /* Switch / configuration input drivers                              */
  /* ---------------------------------------------------------------- */

  private applyAllNets() {
    const sim = this.sim
    const n = this.n
    for (const name of MAIN_SWITCHES) sim.drive(n.SW[name], this.switchKeys[name], this.main[name] ? L1 : L0)
    sim.drive(n.SW_LDDR3, this.switchKeys.LDDR3, this.lddr3 ? L1 : L0)
    sim.drive(n.SW_LDDR4, this.switchKeys.LDDR4, this.lddr4 ? L1 : L0)
    sim.drive(n.SWC, this.switchKeys.SWC, this.swc ? L1 : L0)
    sim.drive(n.SWA, this.switchKeys.SWA, this.swa ? L1 : L0)
    for (let i = 0; i < 8; i++) sim.drive(n.KD[i], this.kdKeys[i], this.kd & (1 << i) ? L1 : L0)
    for (let i = 0; i < 6; i++) sim.drive(n.UA[i], this.uaKeys[i], this.ua & (1 << i) ? L1 : L0)
    for (let i = 0; i < 24; i++) sim.drive(n.MK[i], this.mkKeys[i], this.mk & (1 << i) ? L1 : L0)
    sim.drive(n.CFG_MICRO, this.cfgKeys.MICRO, this.selMicro ? L1 : L0)
    sim.drive(n.CFG_DVCC, this.cfgKeys.DVCC, this.microMode === 'dvcc' ? L1 : L0)
    sim.drive(n.CFG_JA4, this.cfgKeys.JA4, this.ja4 ? L1 : L0)
    sim.drive(n.CFG_CARRYHIGH, this.cfgKeys.CARRYHIGH, this.carryHigh ? L1 : L0)
    sim.drive(n.CFG_PROGRUN, this.cfgKeys.PROGRUN, this.progMode === 'run' ? L1 : L0)
    sim.drive(n.CFG_PROGRD, this.cfgKeys.PROGRD, this.progMode === 'read' ? L1 : L0)
    sim.drive(n.CFG_PROGWR, this.cfgKeys.PROGWR, this.progMode === 'write' ? L1 : L0)
    sim.drive(n.CFG_CONT, this.cfgKeys.CONT, this.runMode === 'continuous' ? L1 : L0)
    sim.drive(n.CFG_RUNCTRL, this.cfgKeys.RUNCTRL, this.runControl === 'run' ? L1 : L0)
    sim.drive(n.CLR_N, this.clrKey, L1)
  }

  private refreshSwitchNets() {
    this.applyAllNets()
    this.sim.settle(240)
  }

  setMainSwitch(name: MainSwitch, value: number | boolean) {
    this.main[name] = value ? 1 : 0
    this.refreshSwitchNets()
  }

  setLddr3(value: number | boolean) {
    this.lddr3 = value ? 1 : 0
    this.refreshSwitchNets()
  }

  setLddr4(value: number | boolean) {
    this.lddr4 = value ? 1 : 0
    this.refreshSwitchNets()
  }

  setKd(value: number) {
    this.kd = value & 0xff
    for (let i = 0; i < 8; i++) this.sim.drive(this.n.KD[i], this.kdKeys[i], this.kd & (1 << i) ? L1 : L0)
    this.sim.settle(160)
  }

  setUa(value: number) {
    this.ua = value & 0x3f
    for (let i = 0; i < 6; i++) this.sim.drive(this.n.UA[i], this.uaKeys[i], this.ua & (1 << i) ? L1 : L0)
    this.sim.settle(200)
  }

  setMk(word: number) {
    this.mk = (word >>> 0) & 0xffffff
    for (let i = 0; i < 24; i++) this.sim.drive(this.n.MK[i], this.mkKeys[i], this.mk & (1 << i) ? L1 : L0)
    this.sim.settle(160)
  }

  setSwc(value: number | boolean) {
    this.swc = value ? 1 : 0
    this.refreshSwitchNets()
  }

  setSwa(value: number | boolean) {
    this.swa = value ? 1 : 0
    this.refreshSwitchNets()
  }

  setProgMode(mode: ProgMode) {
    this.progMode = mode
    this.refreshSwitchNets()
  }

  setRunMode(mode: RunMode) {
    this.runMode = mode
    this.refreshSwitchNets()
  }

  setRunControl(control: RunControl) {
    this.runControl = control
    this.refreshSwitchNets()
  }

  setMicroMode(value: boolean) {
    this.selMicro = value
    this.refreshSwitchNets()
  }

  setDecoderMode(mode: MicroMode) {
    this.microMode = mode
    this.refreshSwitchNets()
  }

  setJa4(value: boolean) {
    this.ja4 = value
    this.refreshSwitchNets()
  }

  setCarryHigh(value: boolean) {
    this.carryHigh = value
    this.refreshSwitchNets()
  }

  /* ---------------- 扩展区外设（实验十至十六） ---------------- */

  setExtChip(chip: ExtChip) {
    this.extensions.setChip(chip)
    this.refreshSwitchNets()
  }

  setExtAnalog(value: number) {
    this.extensions.setAnalog(value)
    this.sim.settle(20)
  }

  dpWrite(side: 'L' | 'R', addr: number, value: number) {
    this.extensions.dpWrite(side, addr, value)
  }

  dpRead(side: 'L' | 'R', addr: number): number {
    return this.extensions.dpRead(side, addr)
  }

  /* ---------------- RISC 处理器（实验十七） ---------------- */

  loadRisc(program: Record<number, number>) {
    this.risc.load(program)
  }

  resetRisc() {
    this.risc.reset()
  }

  stepRisc(cycles: number) {
    this.risc.stepCycles(cycles)
  }

  /* ---------------------------------------------------------------- */
  /* Time base and execution                                           */
  /* ---------------------------------------------------------------- */

  private driveT(index: number, level: Level) {
    this.sim.drive(this.n.T[index], this.timingKeys[index], level)
  }

  /**
   * One machine cycle: non-overlapping T1 → T2 → T3 → T4 phases (160 ns each).
   * T2 latches the microinstruction, T4 clocks datapath latches / µPC.
   */
  pulse(): PulseResult {
    const sim = this.sim
    const n = this.n
    sim.settle(10)
    const executed = this.readUpc()
    const t0 = sim.time + 20
    // Physical TTL propagation adds up to ~80 ns from T2 (µIR latch) to the
    // bus transceivers. Give each T phase 160 ns so buses are stable before
    // T4 clocks every latch (real DVCC machines run T phases in the µs–ms range).
    const step = 160
    const phases: Array<[number, number]> = [
      [0, index(0)],
      [step, index(1)],
      [2 * step, index(2)],
      [3 * step, index(3)],
    ]
    for (let k = 0; k < 4; k++) {
      const [offset, tIdx] = phases[k]
      sim.at(t0 + offset, () => {
        if (tIdx > 0) this.driveT(tIdx - 1, L0)
        this.driveT(tIdx, L1)
      })
    }
    // Count the strobe at the actual output latch, including manual LOAD.
    let load = false
    sim.at(t0 + 3.5 * step, () => { load = sim.level(n.CLK_LOAD) === L1 })
    sim.at(t0 + 4 * step, () => this.driveT(3, L0))
    sim.runUntil(t0 + 5 * step + 180)
    this.pulseCount += 1
    this.ticks += 1

    // 扩展区端口读写：dvcc 微控下 B1B0=10 的周期（WE=0 读 / WE=1 写）。
    const extChip = this.extensions.chip
    if (this.selMicro && this.microMode === 'dvcc' && this.progMode === 'run' && extChip !== 'none') {
      const f = decodeMicro(this.readMir())
      if (f.b1 === 1 && f.b0 === 0) {
        const addr = this.readReg8(n.AR)
        if (f.we === 1) {
          const value = this.readByteNets(n.BUS).value
          this.extensions.writePort(addr, value, this.kd)
        } else {
          this.extensions.portAddr = addr
          this.extensions.lastOp = 'read'
        }
      }
    } else if (!this.selMicro && extChip !== 'none') {
      this.extensions.portAddr = this.readReg8(n.AR)
      this.extensions.lastOp = null
    }
    if (extChip === 'epm240' && !this.selMicro) {
      this.extensions.epmLatchA(this.readReg8(n.DR1))
      this.extensions.epmLatchB(this.readReg8(n.DR2))
      this.extensions.epmEvaluate(this.ua, this.main.ALUB)
    }
    this.extensions.tick(1)

    let wroteRom = false
    if (load) this.loadCount += 1
    if (this.progMode === 'write') {
      this.writeRom(this.ua, this.mk)
      wroteRom = true
      this.lastExecAddr = this.ua
    } else {
      this.lastExecAddr = this.progMode === 'read' ? this.ua : executed
    }
    return { executedAddr: this.lastExecAddr, load, wroteRom }
  }

  runCycles(count: number): PulseResult[] {
    const out: PulseResult[] = []
    for (let i = 0; i < count; i++) out.push(this.pulse())
    return out
  }

  /** Run until the output latch is clocked (LOAD micro-op or manual LOAD). */
  runUntilOutput(maxCycles = 400): PulseResult[] {
    const out: PulseResult[] = []
    for (let i = 0; i < maxCycles; i++) {
      const r = this.pulse()
      out.push(r)
      if (r.load) break
    }
    return out
  }

  reset() {
    const sim = this.sim
    sim.settle(10)
    sim.drive(this.n.CLR_N, this.clrKey, L0)
    sim.settle(70)
    sim.drive(this.n.CLR_N, this.clrKey, L1)
    sim.settle(180)
    this.lastExecAddr = null
  }

  /* ---------------------------------------------------------------- */
  /* Memory / control-store access                                     */
  /* ---------------------------------------------------------------- */

  loadRam(program: Record<number, number>) {
    for (const [addr, value] of Object.entries(program)) this.sram.poke(Number(addr), value)
    this.sim.settle(80)
  }

  clearRam() {
    for (let i = 0; i < 256; i++) this.sram.mem[i] = 0
    this.sim.touch(this.sram.device, 1)
    this.sim.settle(80)
  }

  private romFromChips(): number[] {
    const rom: number[] = new Array(MICRO_ROM_SIZE).fill(0)
    for (let a = 0; a < MICRO_ROM_SIZE; a++) {
      const b0 = this.eproms[0].mem[a]
      const b1 = this.eproms[1].mem[a]
      const b2 = this.eproms[2].mem[a]
      rom[a] = (b0 | (b1 << 8) | (b2 << 16)) >>> 0
    }
    return rom
  }

  getRom(): number[] {
    return this.romFromChips()
  }

  writeRom(addr: number, word: number) {
    const a = addr & 63
    const w = (word >>> 0) & 0xffffff
    this.eproms[0].poke(a, w & 0xff)
    this.eproms[1].poke(a, (w >>> 8) & 0xff)
    this.eproms[2].poke(a, (w >>> 16) & 0xff)
    this.sim.settle(120)
  }

  loadRom(rom: ArrayLike<number>) {
    for (let a = 0; a < MICRO_ROM_SIZE; a++) {
      const w = a < rom.length ? (rom[a] >>> 0) & 0xffffff : 0
      this.eproms[0].mem[a] = w & 0xff
      this.eproms[1].mem[a] = (w >>> 8) & 0xff
      this.eproms[2].mem[a] = (w >>> 16) & 0xff
    }
    this.sim.touch(this.eproms[0].device, 1)
    this.sim.touch(this.eproms[1].device, 1)
    this.sim.touch(this.eproms[2].device, 1)
    this.sim.settle(200)
  }

  loadDefaultRom() {
    this.setDecoderMode('legacy')
    this.loadRom(defaultRom())
  }

  /* ---------------------------------------------------------------- */
  /* Observability                                                     */
  /* ---------------------------------------------------------------- */

  private readUpc(): number {
    const upc = bitsToNumber(this.sim.levelsOf(this.n.UPC))
    return upc.unknown ? 0 : upc.value
  }

  private readMir(): number {
    let w = 0
    for (let i = 0; i < 24; i++) if (this.sim.level(this.n.MIR[i]) === L1) w |= 1 << i
    return w >>> 0
  }

  private readByteNets(nets: number[]): BusReading {
    const levels = this.sim.levelsOf(nets)
    const r = bitsToNumber(levels)
    return { value: r.value, unknown: r.unknown, levels }
  }

  private readReg8(nets: number[]): number {
    const reading = this.readByteNets(nets)
    return reading.value
  }

  snapshot(): BoardSnapshot {
    const sim = this.sim
    const n = this.n
    const L = (net: number) => sim.level(net)
    const busLow = this.readByteNets(n.BUS)
    const busHigh = this.readByteNets(n.HBUS)
    const sw = L(n.E.SWB_OE_N) === L0
    const alu = L(n.E.ALUB_OE_N) === L0
    const shift = L(n.E.SR_OE_N) === L0
    const ram = L(n.RAM_CS_N) === L0 && L(n.RAM_OE_N) === L0 && L(n.RAM_WE_N) === L1
    const pc = L(n.PC_BUF_OE_N) === L0
    const ext = L(n.E.EXT_OE_N) === L0
    const r0 = L(n.R0_BUF_OE_N) === L0
    const r1 = L(n.R1_BUF_OE_N) === L0
    const r2 = L(n.R2_BUF_OE_N) === L0
    const count = [sw, alu, shift, ram, pc, ext, r0, r1, r2].filter(Boolean).length
    const drivers: BusDriverState = {
      sw,
      alu,
      shift,
      ram,
      pc,
      ext,
      r0,
      r1,
      r2,
      count,
      conflict: busLow.unknown || busHigh.unknown || count > 1,
    }
    const mir = this.readMir()
    const aluFn = decodeMicro(mir)
    const carryLow: 0 | 1 = L(n.CARRY_L_N) === L0 ? 1 : 0
    const carryHigh: 0 | 1 = L(n.CARRY_H_N) === L0 ? 1 : 0
    const aluCarry = this.carryHigh && !(this.selMicro && this.microMode === 'dvcc') ? carryHigh : carryLow
    // In manual (non-micro) mode the ALU function switches are UA5..0; show them in inspector even before MIR updates.
    const manualFn = !this.selMicro
      ? {
          ...aluFn,
          s3: this.ua & 32 ? 1 : 0,
          s2: this.ua & 16 ? 1 : 0,
          s1: this.ua & 8 ? 1 : 0,
          s0: this.ua & 4 ? 1 : 0,
          m: this.ua & 2 ? 1 : 0,
          cn: this.ua & 1 ? 1 : 0,
        }
      : aluFn
    return {
      main: { ...this.main },
      lddr3: this.lddr3,
      lddr4: this.lddr4,
      kd: this.kd,
      ua: this.ua,
      mk: this.mk,
      swc: this.swc,
      swa: this.swa,
      progMode: this.progMode,
      runMode: this.runMode,
      runControl: this.runControl,
      selMicro: this.selMicro,
      microMode: this.microMode,
      ja4: this.ja4,
      carryHigh: this.carryHigh,
      dr1: this.readReg8(n.DR1),
      dr2: this.readReg8(n.DR2),
      dr3: this.readReg8(n.DR3),
      dr4: this.readReg8(n.DR4),
      shift: this.readReg8(n.SRQ),
      ar: this.readReg8(n.AR),
      pc: this.readReg8(n.PC),
      ir: this.readReg8(n.IR),
      r0: this.readReg8(n.R0),
      r1: this.readReg8(n.R1),
      r2: this.readReg8(n.R2),
      outLatch: this.readReg8(n.OUT),
      cy: L(n.CY_Q) === L1 ? 1 : 0,
      zi: L(n.ZI_Q) === L1 ? 1 : 0,
      busLow,
      busHigh,
      aluF: this.readReg8(n.FL),
      aluFHigh: this.readReg8(n.FH),
      aluCarry,
      aluCarryLow: carryLow,
      aluCarryHigh: carryHigh,
      aluFn: manualFn,
      aluFnName: aluFunctionName(manualFn),
      upc: this.readUpc(),
      mir,
      lastExecAddr: this.lastExecAddr,
      rom: this.romFromChips(),
      ram: this.sram.dump(),
      drivers,
      highDrivers: { alu },
      ext: this.extensions.snapshot(),
      risc: this.risc.snapshot(),
      t: [L(n.T[0]), L(n.T[1]), L(n.T[2]), L(n.T[3])],
      pulseCount: this.pulseCount,
      loadCount: this.loadCount,
      ticks: this.ticks,
    }
  }

  private watchScope() {
    this.sim.watch([
      ...this.n.T,
      this.n.CLK_DR1,
      this.n.CLK_DR2,
      this.n.CLK_LDAR,
      this.n.CLK_LOAD,
      this.n.CLK_CY,
      this.n.CLK_UPC,
      this.n.CLK_MIR,
      this.n.WR_PULSE,
      this.n.RAM_WE_N,
      this.n.E.ALUB_OE_N,
      this.n.E.SWB_OE_N,
      this.n.E.SR_OE_N,
      this.n.CY_Q,
    ])
  }

  waveSnapshot() {
    return {
      events: this.sim.waveEvents(),
      watched: this.sim.watchedIds().map((id) => ({ net: id, name: this.sim.netName(id) })),
      now: this.sim.time,
    }
  }

  /** Live devices + pin levels for the circuit inspector. */
  deviceSnapshot(): Array<{
    ref: string
    name: string
    kind: string
    note?: string
    pins: Array<{ name: string; level: Level; levelText: string; net: string }>
  }> {
    return this.sim.devices
      .filter((d) => d.pins && d.ref)
      .map((d) => ({
        ref: d.ref!,
        name: d.name,
        kind: d.kind,
        note: d.note,
        pins: this.sim.pinStates(d).map((p) => ({
          ...p,
          levelText: levelName(p.level),
          net: d.pins ? this.sim.netName(d.pins[p.name]) : '',
        })),
      }))
  }

  netLevel(name: string): Level {
    return this.sim.level(name)
  }

  readRam(addr: number): number {
    return this.sram.peek(addr)
  }

  readRom(addr: number): number {
    return this.romFromChips()[addr & 63]
  }

  describeMicro(addr: number | null): { hex: string; fields: string } {
    if (addr === null) return { hex: '------', fields: '尚未执行' }
    const w = this.readRom(addr)
    const f = decodeMicro(w)
    return {
      hex: microToHex(w),
      fields: `A=${f.a} B=${f.b} C=${f.c} UA=${f.ua.toString(16).padStart(2, '0').toUpperCase()}`,
    }
  }
}

function index(n: number): number {
  return n
}

export { decodeMicro, microToHex, aluFunctionName, STRONG }
