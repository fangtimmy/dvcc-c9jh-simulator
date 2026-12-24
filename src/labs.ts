import type { BoardSnapshot, MainSwitch, ProgMode, RunControl, RunMode } from './sim/board'
import { SAMPLE_WORD, MONITOR_PROGRAM } from './sim/microcode'
import {
  COMPLEX_PROGRAM, complexRom, SHIFT_PROGRAM, shiftRom,
  EXT8255_PROGRAM, EXT8253_PROGRAM, ADC0809_PROGRAM, DAC0832_PROGRAM, OUT8212_PROGRAM, RISC_PROGRAM,
  ext8255Rom, ext8253Rom, out8212Rom,
} from './sim/modelPrograms'

export type LabAction =
  | { type: 'reset' }
  | { type: 'main'; name: MainSwitch; value: 0 | 1 }
  | { type: 'lddr3'; value: 0 | 1 }
  | { type: 'lddr4'; value: 0 | 1 }
  | { type: 'kd'; value: number }
  | { type: 'ua'; value: number }
  | { type: 'mk'; value: number }
  | { type: 'swc'; value: 0 | 1 }
  | { type: 'swa'; value: 0 | 1 }
  | { type: 'prog'; value: ProgMode }
  | { type: 'runMode'; value: RunMode }
  | { type: 'runControl'; value: RunControl }
  | { type: 'micro'; value: boolean }
  | { type: 'ja4'; value: boolean }
  | { type: 'carryHigh'; value: boolean }
  | { type: 'pulse' }
  | { type: 'pulses'; count: number }
  | { type: 'ram'; program: Record<number, number> }
  | { type: 'ramClear' }
  | { type: 'romDefault' }
  | { type: 'dvccRom'; words: Uint32Array }
  | { type: 'rom'; addr: number; word: number }
  | { type: 'runUntilOutput'; max?: number }
  | { type: 'extChip'; value: import('./sim/extensions').ExtChip }
  | { type: 'extAnalog'; value: number }
  | { type: 'dpWrite'; side: 'L' | 'R'; addr: number; value: number }
  | { type: 'dpRead'; side: 'L' | 'R'; addr: number }
  | { type: 'riscLoad'; program: Record<number, number> }
  | { type: 'riscReset' }
  | { type: 'riscStep'; count: number }

export interface LabStep {
  title: string
  detail: string
  observe?: string
  actions: LabAction[]
  done: (s: BoardSnapshot) => boolean
}

export interface Lab {
  id: string
  num: number | null
  title: string
  short: string
  tag: '手控' | '微程序' | '整机' | '扩展' | '自由'
  duration: string
  goal: string
  theory: string[]
  notes?: string[]
  preset: LabAction[]
  steps: LabStep[]
}

const m = (name: MainSwitch, value: 0 | 1): LabAction => ({ type: 'main', name, value })
const pulse: LabAction = { type: 'pulse' }
const pulses = (count: number): LabAction => ({ type: 'pulses', count })
const mainReset = [
  m('LDPC', 0),
  m('PCB', 1),
  m('WE', 0),
  m('CE', 1),
  m('LOAD', 0),
  m('LDAR', 0),
  m('SWB', 1),
  m('AR', 1),
  m('LDDR2', 0),
  m('LDDR1', 0),
  m('299B', 1),
  m('ALUB', 1),
] as LabAction[]

const manualPreset = (overrides: Partial<Record<MainSwitch, 0 | 1>> = {}): LabAction[] => [
  ...mainReset.map((a) => (a.type === 'main' && overrides[a.name] !== undefined ? m(a.name, overrides[a.name]!) : a)),
  { type: 'lddr3', value: 0 },
  { type: 'lddr4', value: 0 },
  { type: 'kd', value: 0 },
  { type: 'ua', value: 0 },
  { type: 'swc', value: 0 },
  { type: 'swa', value: 0 },
  { type: 'prog', value: 'run' },
  { type: 'runMode', value: 'single' },
  { type: 'runControl', value: 'run' },
  { type: 'micro', value: false },
  { type: 'ja4', value: false },
  { type: 'carryHigh', value: false },
  { type: 'ramClear' },
  { type: 'reset' },
]

function modelPreset(words: Uint32Array, program: number[]): LabAction[] {
  return [
    ...manualPreset(),
    { type: 'micro', value: true }, { type: 'ja4', value: true },
    { type: 'swc', value: 1 }, { type: 'swa', value: 1 },
    { type: 'dvccRom', words }, { type: 'ram', program },
  ]
}


const HEX2 = (v: number) => (v & 0xff).toString(16).toUpperCase().padStart(2, '0')

/** 把一步里的动作 DSL 翻译成学生看得懂的操作清单。 */
export function describeActions(actions: LabAction[]): string[] {
  const out: string[] = []
  for (const a of actions) {
    switch (a.type) {
      case 'reset': out.push('按总清（复位）'); break
      case 'main': out.push(`${a.name}=${a.value}`); break
      case 'lddr3': out.push(`LDDR3=${a.value}`); break
      case 'lddr4': out.push(`LDDR4=${a.value}`); break
      case 'kd': out.push(`KD=${HEX2(a.value)}H`); break
      case 'ua': out.push(`UA5–0=${a.value.toString(2).padStart(6, '0')}B（${HEX2(a.value)}H）`); break
      case 'mk': out.push(`MK24–1=${a.value.toString(16).toUpperCase().padStart(6, '0')}H`); break
      case 'swc': out.push(`SWC=${a.value}`); break
      case 'swa': out.push(`SWA=${a.value}`); break
      case 'prog': out.push(`编程开关=${a.value === 'run' ? '运行' : a.value === 'read' ? '读' : '写'}`); break
      case 'runMode': out.push(`运行方式=${a.value === 'single' ? '单步' : '连续'}`); break
      case 'runControl': out.push(`运行控制=${a.value === 'run' ? '运行' : '停止'}`); break
      case 'micro': out.push(a.value ? 'JA6=微控' : 'JA6=手控'); break
      case 'ja4': out.push(a.value ? 'JA4=接通' : 'JA4=断开'); break
      case 'carryHigh': out.push(a.value ? '16 位进位级联=接通' : '16 位进位级联=断开'); break
      case 'pulse': out.push('按单脉冲'); break
      case 'pulses': out.push(`按单脉冲×${a.count}`); break
      case 'runUntilOutput': out.push('连续运行至 OUT 锁存'); break
      case 'ram': out.push('装载主存程序'); break
      case 'ramClear': out.push('清空主存'); break
      case 'romDefault': out.push('恢复默认控存'); break
      case 'dvccRom': out.push('装载 24 位控存镜像'); break
      case 'rom': out.push(`写 28C16[${HEX2(a.addr)}H]=${a.word.toString(16).toUpperCase().padStart(6, '0')}H`); break
      case 'extChip': out.push(`扩展区 JP1 选择：${a.value === 'none' ? '不接' : a.value}`); break
      case 'extAnalog': out.push(`模拟电位器=${HEX2(a.value)}H`); break
      case 'dpWrite': out.push(`${a.side === 'L' ? '左' : '右'}端口写 [${HEX2(a.addr)}H]=${HEX2(a.value)}H`); break
      case 'dpRead': out.push(`${a.side === 'L' ? '左' : '右'}端口读 [${HEX2(a.addr)}H]`); break
      case 'riscLoad': out.push('装载 RISC 监控程序'); break
      case 'riscReset': out.push('RISC 复位（PC=00H）'); break
      case 'riscStep': out.push(`RISC 单步×${a.count} 个机器周期`); break
    }
  }
  return out
}

export const LABS: Lab[] = [
  {
    id: 'lab1',
    num: 1,
    title: '8 位算术逻辑运算',
    short: 'ALU 8 位',
    tag: '手控',
    duration: '约 8 分钟',
    goal: '掌握运算器数据通路，验证两片 74LS181 构成的 8 位 ALU 的组合功能。',
    theory: [
      'KD7–0 经 U51（74LS245）送到内部总线 BUSD0–7，再分别锁存入 U29（DR1）和 U30（DR2）。',
      'U31/U32 两片 74LS181 组成 8 位 ALU：低四位 U31 的 CN4 接高四位 U32 的 CN。F 经 U33（74LS245）送回总线。',
      'UA5–UA0 手动用作 S3 S2 S1 S0 M CN 六个功能开关；ALUB=0 打开 ALU 输出门，SWB=0 打开开关输入门。',
    ],
    notes: [
      'ALUB、SWB 为低电平使能：开关拨 0 才“接通”。',
      '手控时 AR 必须置 1，否则 T4 会把进位锁进 CY。',
      '本机把每一条微命令都走完整 T1–T4 时序，单脉冲按钮就是启动运行一次。',
    ],
    preset: manualPreset(),
    steps: [
      {
        title: '准备并置入 KD=35H',
        detail: '确认 ALUB=1（ALU 高阻）、AR=1；KD 开关置 35H。SWB=0 打开 U51，LDDR1=1 选通 DR1。',
        observe: '总线指示灯 LZD7–0 应显示 0011 0101。',
        actions: [m('ALUB', 1), m('AR', 1), m('SWB', 0), m('LDDR1', 1), m('LDDR2', 0), { type: 'kd', value: 0x35 }, { type: 'ua', value: 0 }],
        done: (s) => s.kd === 0x35 && s.main.SWB === 0 && s.main.LDDR1 === 1 && s.main.ALUB === 1 && s.busLow.value === 0x35 && !s.drivers.conflict,
      },
      {
        title: 'T4 脉冲把 35H 锁入 DR1',
        detail: '按一次「单脉冲」。CLK_DR1 = T4 · LDDR1，74LS273 在 T4 上升沿把总线上的 35H 锁入 Q 端。',
        observe: 'DR1 = 35H。因为 LDDR2=0，DR2 不变。',
        actions: [pulse],
        done: (s) => s.dr1 === 0x35 && s.dr2 === 0,
      },
      {
        title: 'KD=48H，改选 DR2 并置数',
        detail: 'KD 置 48H；LDDR1=0、LDDR2=1，再按一次脉冲。',
        observe: 'DR2 = 48H；DR1 仍为 35H。',
        actions: [{ type: 'kd', value: 0x48 }, m('LDDR1', 0), m('LDDR2', 1), pulse],
        done: (s) => s.dr1 === 0x35 && s.dr2 === 0x48,
      },
      {
        title: '切到 ALU：S=1001、M=0、CN=1 → A 加 B',
        detail: 'SWB=1 关闭输入，ALUB=0 打开 ALU 输出，LDDR1=LDDR2=0。UA5–UA0 拨 100101（S3 S2 S1 S0 M CN）。',
        observe: '组合逻辑直接出结果：LZD7–0 = 0111 1101（7DH）＝ 35H + 48H。',
        actions: [m('SWB', 1), m('ALUB', 0), m('LDDR2', 0), { type: 'ua', value: 0b100101 }],
        done: (s) => s.busLow.value === 0x7d && s.drivers.alu && s.ua === 0b100101,
      },
      {
        title: '验证逻辑功能 A：F = A',
        detail: '保持 SWB=1、ALUB=0，把 UA5–UA0 拨为 111111（S=1111，M=1）。',
        observe: '总线显示 DR1 = 35H，说明 74LS181 的逻辑功能 F=A 正确。',
        actions: [{ type: 'ua', value: 0b111111 }],
        done: (s) => s.busLow.value === 0x35 && s.drivers.alu,
      },
      {
        title: '验证逻辑功能 B：F = B',
        detail: '把 UA5–UA0 拨为 101011（S=1010，M=1）。',
        observe: '总线显示 DR2 = 48H，逻辑功能 F=B 正确。',
        actions: [{ type: 'ua', value: 0b101011 }],
        done: (s) => s.busLow.value === 0x48 && s.drivers.alu,
      },
    ],
  },
  {
    id: 'lab2',
    num: 2,
    title: '带进位控制的 8 位运算',
    short: '进位 / CY',
    tag: '手控',
    duration: '约 10 分钟',
    goal: '验证进位锁存器 74LS74 的作用，观察 CY 如何回馈到 ALU 的进位输入。',
    theory: [
      'U32（高四位 74LS181）的 CN4 经反相后送 74LS74（UN5B）的 D；CLK_CY = T4 · AR_EN，AR 开关为 0 时允许在 T4 锁存进位。',
      '进位回馈：CN_ALU = CN · ( /AR_EN + /CY )。所以 AR=0 时，一旦 CY=1，CN 开关将被 CY 屏蔽，进位输入保持有效。',
      '清零 CY 的方法：S=0000、M=0、CN=1 时 ALU 执行 A+1；只要 DR1≠FFH 就不会再产生进位，T4 便把 CY 清 0。',
    ],
    notes: ['指导书把 CN 的 0/1 写得较绕；按真实 74LS181 引脚：CN=1 无进位，CN=0 有进位。', '本实验使用 55H 与 AAH，正好覆盖“和为零且进位”的边界。'],
    preset: manualPreset(),
    steps: [
      {
        title: '置 DR1=55H，DR2=AAH',
        detail: 'ALUB=1、AR=1、SWB=0。先 KD=55H、LDDR1=1 按一次脉冲；再 KD=AAH、LDDR1=0、LDDR2=1 按一次脉冲；最后断开两个 LDDR。',
        observe: 'DR1=55H，DR2=AAH，CY 仍为 0。',
        actions: [
          m('CE', 1), m('ALUB', 1), m('AR', 1), m('SWB', 0), m('LDDR1', 1), m('LDDR2', 0), { type: 'kd', value: 0x55 }, pulse,
          m('LDDR1', 0), m('LDDR2', 1), { type: 'kd', value: 0xaa }, pulse, m('LDDR2', 0),
        ],
        done: (s) => s.dr1 === 0x55 && s.dr2 === 0xaa && s.cy === 0,
      },
      {
        title: '进入进位模式并清 CY',
        detail: 'SWB=1、ALUB=0、AR=0；UA5–UA0 拨 000001（S=0000，M=0，CN=1），按一次脉冲。AR=0 使能 CY 时钟。',
        observe: 'ALU 执行 55H+0+1=56H 不产生进位，T4 把 CY 锁为 0；随后反馈释放，总线回到 55H。',
        actions: [m('SWB', 1), m('ALUB', 0), m('AR', 0), { type: 'ua', value: 0b000001 }, pulse],
        done: (s) => s.cy === 0 && s.busLow.value === 0x55 && s.main.AR === 0,
      },
      {
        title: 'CN=0 做 55H + AAH + 1，并锁存进位',
        detail: 'UA5–UA0 拨 100100（S=1001，M=0，CN=0），此时 ALU 组合输出 00H 且 CN4 有效；按一次脉冲把进位锁入 CY。',
        observe: 'LZD7–0 全灭（ALU=00H）；CY 灯亮，表示 55H+AAH+1 = 100H。',
        actions: [{ type: 'ua', value: 0b100100 }, pulse],
        done: (s) => s.cy === 1 && s.busLow.value === 0x00,
      },
      {
        title: 'CY 回馈验证：把 CN 拨回 1，结果仍是 00H',
        detail: 'UA5–UA0 改为 100101（S=1001，M=0，CN=1）。由于 CY=1 且 AR=0，进位输入被 CY 强制有效；按一次脉冲 CY 保持为 1。',
        observe: '虽然 CN 开关是 1，ALU 仍算 55H+AAH+1=00H，CY=1 —— 这就是带进位反馈。',
        actions: [{ type: 'ua', value: 0b100101 }, pulse],
        done: (s) => s.cy === 1 && s.busLow.value === 0x00 && s.ua === 0b100101,
      },
      {
        title: '再次清除 CY',
        detail: 'UA5–UA0 拨回 000001（S=0000，M=0，CN=1）。此时 CY=1 先使 ALU 算 55H+1=56H，不产生进位；按一次脉冲 CY 被清 0。',
        observe: 'CY 灯灭。随后进位反馈失效，总线显示 55H。',
        actions: [{ type: 'ua', value: 0b000001 }, pulse],
        done: (s) => s.cy === 0 && s.busLow.value === 0x55,
      },
    ],
  },
  {
    id: 'lab3',
    num: 3,
    title: '16 位算术逻辑运算',
    short: 'ALU 16 位',
    tag: '手控',
    duration: '约 10 分钟',
    goal: '掌握四片 74LS181 并/串构成 16 位 ALU 的数据通路，验证字节间进位。',
    theory: [
      '高 8 位 ALU（U31′/U32′）的 A、B 输入来自 DR3、DR4；低 8 位结果仍在 BUSD0–7 显示，高 8 位结果经 U33′ 送到 KBUS0–7（LZD8–15）。',
      '四个 74LS273 的输入都并接在 8 位内部总线上，所以 16 位操作数要分四次、每次 8 位用 KD 开关置入。',
      '低字节 U32 的 CN4 直接作为高字节 U31′ 的 CN 输入（ZI2/CN4 短路片）；高字节 U32′ 的 CN4 是 16 位最终进位，可经 AR=0 锁入 CY。',
    ],
    preset: [...manualPreset(), { type: 'carryHigh', value: true }],
    steps: [
      {
        title: '低字节置数：DR1=FFH，DR2=01H',
        detail: 'ALUB=1、SWB=0。KD=FFH，LDDR1=1 按一次脉冲；KD=01H，LDDR1=0、LDDR2=1 再按一次脉冲；然后 LDDR2=0。',
        observe: 'DR1=FFH、DR2=01H。',
        actions: [
          m('AR', 1), m('CE', 1), m('ALUB', 1), m('SWB', 0), m('LDDR1', 1), m('LDDR2', 0), { type: 'lddr3', value: 0 }, { type: 'lddr4', value: 0 }, { type: 'kd', value: 0xff }, pulse,
          m('LDDR1', 0), m('LDDR2', 1), { type: 'kd', value: 0x01 }, pulse, m('LDDR2', 0),
        ],
        done: (s) => s.dr1 === 0xff && s.dr2 === 0x01,
      },
      {
        title: '高字节置数：DR3=12H，DR4=56H',
        detail: '高 8 位用高位模块上的 LDDR3、LDDR4 开关：KD=12H、LDDR3=1 按一次脉冲；KD=56H、LDDR3=0、LDDR4=1 再按一次脉冲；最后关掉 LDDR4。',
        observe: 'DR3=12H、DR4=56H，16 位操作数 A=12FFH，B=5601H。',
        actions: [
          { type: 'lddr3', value: 1 }, { type: 'kd', value: 0x12 }, pulse,
          { type: 'lddr3', value: 0 }, { type: 'lddr4', value: 1 }, { type: 'kd', value: 0x56 }, pulse, { type: 'lddr4', value: 0 },
        ],
        done: (s) => s.dr3 === 0x12 && s.dr4 === 0x56 && s.dr1 === 0xff && s.dr2 === 0x01,
      },
      {
        title: '16 位相加：S=1001、M=0、CN=1，观察低/高总线',
        detail: 'SWB=1、ALUB=0、四个 LDDR=0；UA5–UA0 拨 100101。低字节 CH=1 会经 CN4 级联到高字节。',
        observe: 'LZD7–0 = 00H，LZD15–8 = 69H → 12FFH + 5601H = 6900H。',
        actions: [m('SWB', 1), m('ALUB', 0), m('LDDR1', 0), m('LDDR2', 0), { type: 'lddr3', value: 0 }, { type: 'lddr4', value: 0 }, { type: 'ua', value: 0b100101 }],
        done: (s) => s.busLow.value === 0x00 && s.busHigh.value === 0x69 && s.aluFHigh === 0x69,
      },
      {
        title: '16 位溢出：F0FFH + 1201H，并用 AR=0 锁存最高进位',
        detail: '先把高字节 DR3 改为 F0H、DR4 改为 12H（SWB=0、ALUB=1 分时置数）；再 SWB=1、ALUB=0、AR=0、UA=100101，按一次脉冲。',
        observe: '锁存前结果是 10300H（低 00H、高 03H），最高进位 CY=1；T4 锁存后 CY 反馈到低字节 ALU 的 CN，低字节显示变为 01H —— 这是进位反馈门的真实效果。',
        actions: [
          m('SWB', 0), m('ALUB', 1), m('LDDR1', 0), m('LDDR2', 0),
          { type: 'lddr3', value: 1 }, { type: 'kd', value: 0xf0 }, pulse,
          { type: 'lddr3', value: 0 }, { type: 'lddr4', value: 1 }, { type: 'kd', value: 0x12 }, pulse, { type: 'lddr4', value: 0 },
          m('SWB', 1), m('ALUB', 0), m('AR', 0), { type: 'ua', value: 0b100101 }, pulse,
        ],
        done: (s) => s.cy === 1 && s.busHigh.value === 0x03 && s.busLow.value === 0x01,
      },
    ],
  },
  {
    id: 'lab4',
    num: 4,
    title: '移位运算器',
    short: '74LS299',
    tag: '手控',
    duration: '约 8 分钟',
    goal: '验证 74LS299 的并行置数、左移、右移与循环移位功能。',
    theory: [
      '74LS299（U34）的 8 位 D 输入接内部总线，Q 输出经 U35（74LS245）送回总线。SWB=1、ALUB=1、299B=0 且 JA4 接通时，只有移位寄存器驱动总线。',
      '控制门 U36 把 UA3=S1、UA2=S0、UA1=M 组合后送入 299：S1S0=11 置数；S1S0=01 移位（M=0 左移、M=1 右移）；S1S0=10 循环移位；S1S0=00 保持。',
      '置数时先令 299B=1 关断 299 输出，避免和 KD 开关三态门在总线上“打架”；置完再令 SWB=1、299B=0 观察结果。',
    ],
    notes: ['左移指数值向高位移动（Q0→Q7，低位补 0）；右移指 Q7→Q0，高位补 0。', '如果你按指导书接线时看到总线冲突灯亮，检查是否同时导通了 SWB 与 299 输出。'],
    preset: [...manualPreset({ SWB: 1, '299B': 1, ALUB: 1 }), { type: 'ja4', value: true }],
    steps: [
      {
        title: 'KD=B5H，并行置入 74LS299',
        detail: 'SWB=0 开输入，299B=1 关 299 输出，ALUB=1 关 ALU；UA5–UA0 拨 001100（S1=1,S0=1,M=0）。按一次脉冲，299 在 T4 锁存总线。',
        observe: '此时总线由 KD 驱动显示 B5H；移位寄存器内部 Q = B5H。',
        actions: [m('ALUB', 1), m('SWB', 0), m('299B', 1), { type: 'kd', value: 0xb5 }, { type: 'ua', value: 0b001100 }, pulse],
        done: (s) => s.shift === 0xb5,
      },
      {
        title: '关输入、开 299 输出，总线上显示 B5H',
        detail: 'SWB=1、299B=0。U35 的 /OE 变为 0，Q7–0 经 74LS245 驱动 BUSD0–7。',
        observe: 'LZD7–0 = 1011 0101（B5H），总线驱动器指示只有 “移位寄存器”。',
        actions: [m('SWB', 1), m('299B', 0)],
        done: (s) => s.busLow.value === 0xb5 && s.drivers.shift && s.main['299B'] === 0,
      },
      {
        title: '左移一位：S1S0=01，M=0',
        detail: 'UA5–UA0 拨 000100，按一次脉冲。',
        observe: 'B5H << 1 = 6AH，总线同步显示 6AH。',
        actions: [{ type: 'ua', value: 0b000100 }, pulse],
        done: (s) => s.shift === 0x6a && s.busLow.value === 0x6a,
      },
      {
        title: '右移一位：S1S0=01，M=1',
        detail: 'UA5–UA0 拨 000110，按一次脉冲。',
        observe: '6AH >> 1 = 35H。',
        actions: [{ type: 'ua', value: 0b000110 }, pulse],
        done: (s) => s.shift === 0x35 && s.busLow.value === 0x35,
      },
      {
        title: '重装 B5H，再循环左移一位',
        detail: '先令 SWB=0、299B=1、KD=B5H、UA=001100 并打脉冲重新置数；随后 SWB=1、299B=0、UA=001000（S1S0=10，M=0），再打一次脉冲。',
        observe: 'B5H 循环左移 = 6BH（最高位 1 回到最低位）。',
        actions: [
          m('SWB', 0), m('299B', 1), { type: 'kd', value: 0xb5 }, { type: 'ua', value: 0b001100 }, pulse,
          m('SWB', 1), m('299B', 0), { type: 'ua', value: 0b001000 }, pulse,
        ],
        done: (s) => s.shift === 0x6b && s.busLow.value === 0x6b,
      },
    ],
  },
  {
    id: 'lab5',
    num: 5,
    title: '存储器读写实验',
    short: '6264 SRAM',
    tag: '手控',
    duration: '约 10 分钟',
    goal: '掌握 6264 静态 RAM 的地址锁存、写入与读出时序。',
    theory: [
      '地址由 74LS273（U37）锁存：D 接内部总线，CLK = T3 · LDAR，输出 A0–A7 接 6264，LAD7–0 显示地址。',
      '6264 的 /CS1 = CE 开关（0 选中），/WE = /(WE · T3)，/OE 接地。CE=0、WE=0 时数据输出驱动总线；CE=0、WE=1 时 T3 脉冲在 /WE 上升沿写入。',
      '因为高位地址 A8–A12 接地，实际可用容量为 256 字节。',
    ],
    notes: ['教材中把写信号写成 W/R′，本面板丝印为 WE：本机约定 WE=1 写、WE=0 读。', '写数据时 SWB 保持 0，数据由 KD 直接上总线；读出时 SWB=1，避免和 6264 争总线。'],
    preset: manualPreset({ SWB: 0, CE: 1, WE: 0, LDAR: 0, ALUB: 1 }),
    steps: [
      {
        title: '把地址 00H 送入 AR',
        detail: 'KD=00H，SWB=0，CE=1，WE=0，LDAR=1；按一次脉冲。T3 上升沿把地址锁进 U37。',
        observe: '地址灯 LAD7–0 全灭；AR=00H。',
        actions: [m('ALUB', 1), m('SWB', 0), m('CE', 1), m('WE', 0), { type: 'kd', value: 0x00 }, m('LDAR', 1), pulse],
        done: (s) => s.ar === 0x00 && s.main.LDAR === 1,
      },
      {
        title: '向 00H 单元写入 11H',
        detail: 'LDAR=0；KD=11H，SWB=0，CE=0 选中芯片，WE=1 准备写；按一次脉冲。T3 期间 /WE 被拉低，T3 结束时上升沿把 11H 写入。',
        observe: '6264 的存储单元 [00H] 变为 11H；总线仍显示 KD 的 11H。',
        actions: [m('LDAR', 0), m('SWB', 0), m('CE', 0), m('WE', 1), { type: 'kd', value: 0x11 }, pulse],
        done: (s) => s.ram[0x00] === 0x11 && s.ar === 0x00,
      },
      {
        title: '读出 00H 单元',
        detail: '先按读地址流程：KD=00H、CE=1、WE=0、SWB=0、LDAR=1 打一次脉冲；再令 LDAR=0、SWB=1、CE=0、WE=0。',
        observe: 'CE=0 且 WE=0 时 6264 输出驱动总线，LZD7–0 显示 0001 0001（11H）。',
        actions: [
          m('SWB', 0), m('CE', 1), m('WE', 0), m('LDAR', 1), { type: 'kd', value: 0x00 }, pulse,
          m('LDAR', 0), m('SWB', 1), m('CE', 0), m('WE', 0),
        ],
        done: (s) => s.busLow.value === 0x11 && s.drivers.ram && s.ar === 0x00,
      },
      {
        title: '把地址 0BH 送入 AR',
        detail: 'SWB=0、CE=1、WE=0、LDAR=1，KD=0BH，按一次脉冲。',
        observe: 'LAD7–0 显示 0000 1011；AR=0BH。',
        actions: [m('SWB', 0), m('CE', 1), m('WE', 0), m('LDAR', 1), { type: 'kd', value: 0x0b }, pulse],
        done: (s) => s.ar === 0x0b && s.ram[0x00] === 0x11,
      },
      {
        title: '向 0BH 单元写入 2AH',
        detail: 'LDAR=0，KD=2AH，SWB=0，CE=0，WE=1，按一次脉冲。',
        observe: '[0BH] = 2AH。',
        actions: [m('LDAR', 0), m('SWB', 0), m('CE', 0), m('WE', 1), { type: 'kd', value: 0x2a }, pulse],
        done: (s) => s.ram[0x0b] === 0x2a,
      },
      {
        title: '读出 0BH 单元验证 2AH',
        detail: 'KD=0BH、SWB=0、CE=1、WE=0、LDAR=1 打脉冲锁地址；随后 LDAR=0、SWB=1、CE=0、WE=0 读。',
        observe: '总线显示 0010 1010（2AH），与写入值一致。',
        actions: [
          m('SWB', 0), m('CE', 1), m('WE', 0), m('LDAR', 1), { type: 'kd', value: 0x0b }, pulse,
          m('LDAR', 0), m('SWB', 1), m('CE', 0), m('WE', 0),
        ],
        done: (s) => s.busLow.value === 0x2a && s.drivers.ram && s.ar === 0x0b,
      },
    ],
  },
  {
    id: 'lab6',
    num: 6,
    title: '微程序控制器',
    short: 'µROM / 单步',
    tag: '微程序',
    duration: '约 12 分钟',
    goal: '掌握 28C16 控制存储器的写入/读出，理解 24 位微指令格式、µPC 时序与 P(1)/P(4) 分支。',
    theory: [
      '24 位微指令：S3 S2 S1 S0 M CN WE B1 B0（9 位直接控制）＋ A 字段（3 位，目的锁存器）＋ B 字段（3 位，总线源）＋ C 字段（3 位，测试/PC/进位）＋ UA5–0（6 位后续微地址）。',
      'JA6=微控时控制信号由微指令译码产生；编程开关置“写”时，UA5–0 选 EEPROM 地址，MK24–1 给 24 位数据，按启动运行在 T4 写入选中的 28C16。',
      '置“读”时，UA 选地址，T2 把 EEPROM 输出锁入微命令寄存器 U23/U24/U28，LMD24–1 显示读出的微指令。置“运行”时，T2 从 ROM[µPC] 取微指令，T4 执行并由 U30G 形成下一 µPC。',
    ],
    notes: ['表中 S 位次序为 S3 S2 S1 S0；UA5–UA0 对应 S3 S2 S1 S0 M CN（手控时）。', '指导书表 3-6 的 A/B/C 位号与 24 位总宽存在冲突，本仿真采用 9+3+3+3+6 布局，所有译码在“微程序”工作台与“电路与信号”中可见。'],
    preset: [
      ...mainReset,
      { type: 'lddr3', value: 0 }, { type: 'lddr4', value: 0 },
      { type: 'kd', value: 0 }, { type: 'ua', value: 0 }, { type: 'mk', value: 0 },
      { type: 'swc', value: 0 }, { type: 'swa', value: 0 },
      { type: 'prog', value: 'run' }, { type: 'runMode', value: 'single' }, { type: 'runControl', value: 'run' },
      { type: 'micro', value: true }, { type: 'ja4', value: false }, { type: 'carryHigh', value: false },
      { type: 'ramClear' }, { type: 'ram', program: { 0x00: 0x11, 0x01: 0x22 } },
      { type: 'romDefault' }, { type: 'reset' },
    ],
    steps: [
      {
        title: '写微程序：UA=14H，MK=示例字，编程=写',
        detail: '把编程开关置「写」、运行方式「单步」、运行控制「运行」；UA 开关置 14H，24 位 MK 开关置示例字（见右侧位栏）。按一次启动运行。',
        observe: '28C16 在 T4 把 MK24–1 写入地址 14H；µPC 不前进。',
        actions: [{ type: 'prog', value: 'write' }, { type: 'runMode', value: 'single' }, { type: 'runControl', value: 'run' }, { type: 'ua', value: 0x14 }, { type: 'mk', value: SAMPLE_WORD }, pulse],
        done: (s) => s.rom[0x14] === SAMPLE_WORD,
      },
      {
        title: '读微程序：编程=读，按启动运行',
        detail: '编程开关拨到「读」，UA 仍为 14H，按一次启动运行。T2 时刻 EEPROM 数据经三态门锁入微命令寄存器。',
        observe: 'LMD24–1 显示的 24 位与写入的示例字完全一致（右侧 µIR 面板可逐位核对）。',
        actions: [{ type: 'prog', value: 'read' }, { type: 'ua', value: 0x14 }, pulse],
        done: (s) => s.mir === SAMPLE_WORD && s.lastExecAddr === 0x14,
      },
      {
        title: '切回运行：SWC=SWA=0 总清，单步执行 00H 控制台命令',
        detail: '编程=运行，运行方式=单步，运行控制=运行；SWC=0、SWA=0。拨动总清后按一次启动运行。',
        observe: '00H 的 C 字段为 P(4)：根据 {SWC,SWA}=00 转移到 18H（连续读内存微程序入口）。',
        actions: [{ type: 'prog', value: 'run' }, { type: 'runMode', value: 'single' }, { type: 'runControl', value: 'run' }, { type: 'swc', value: 0 }, { type: 'swa', value: 0 }, { type: 'reset' }, pulse],
        done: (s) => s.upc === 0x18 && s.lastExecAddr === 0x00,
      },
      {
        title: '单步两次：送地址并读 RAM[00H] → DR1',
        detail: '再按两次启动运行：18H 执行 PC→AR、PC+1；19H 执行 RAM→BUS、BUS→DR1。',
        observe: 'AR=00H，PC=01H，DR1=11H，µPC=1AH。',
        actions: [pulses(2)],
        done: (s) => s.upc === 0x1a && s.dr1 === 0x11 && s.ar === 0x00 && s.pc === 0x01,
      },
      {
        title: '单步一次：DR1 经 ALU 直通送输出锁存',
        detail: '按一次启动运行执行 1AH：B 字段选 ALU→BUS，B1B0=00 让 ALU 取 DR1 直通，A 字段 LOAD 把结果锁入 U53。',
        observe: '两位数码管显示 11；µPC 回到 18H，循环读下一单元。',
        actions: [pulse],
        done: (s) => s.outLatch === 0x11 && s.upc === 0x18,
      },
      {
        title: '连续再读 3 条微指令，观察下一单元',
        detail: '快速执行 3 个脉冲（18H→19H→1AH）：读 RAM[01H]=22H 并送数码管。',
        observe: '数码管显示 22；AR=01H，PC=02H，µPC=18H。',
        actions: [pulses(3)],
        done: (s) => s.outLatch === 0x22 && s.pc === 0x02,
      },
    ],
  },
  {
    id: 'lab7',
    num: 7,
    title: '基本模型机设计与实现',
    short: '模型机整机',
    tag: '整机',
    duration: '约 15 分钟',
    goal: '让 IN、ADD、STA、OUT、JMP 五条机器指令在真实门级硬件上自动取指、译码、执行并循环。',
    theory: [
      '监控程序：00H IN（KD→R0）；01H 10H / 02H 0AH → ADD [0AH]；03H 20H / 04H 0BH → STA [0BH]；05H 30H / 06H 0BH → OUT [0BH]；07H 40H / 08H 00H → JMP 00H；[0AH]=05H 为自定义加数，[0BH] 存结果。',
      'P(1) 用 IR7–IR4 五路分支：0→IN(09H)，1→ADD(03H)，2→STA(0AH)，3→OUT(0DH)，4→JMP(11H)。P(4) 用 SWC/SWA：00 读内存、01 写内存、11 运行程序。',
      'DR1/DR2(U29/U30)→U31/U32(74LS181)→U33(74LS245)→BUS。U52 为 6264，U41 为 R0，U38/U39 组成 PC，经 U40 送上总线。',
    ],
    notes: ['启动前请确认：编程开关=运行，运行控制=运行，SWC=SWA=1。', '结果 = KD 输入值 + [0AH]。默认 [0AH]=05H、KD=03H，所以输出 08H。修改 KD 或 RAM[0AH] 可做不同加法。'],
    preset: [
      ...mainReset,
      { type: 'lddr3', value: 0 }, { type: 'lddr4', value: 0 },
      { type: 'kd', value: 0 }, { type: 'ua', value: 0 }, { type: 'mk', value: 0 },
      { type: 'swc', value: 1 }, { type: 'swa', value: 1 },
      { type: 'prog', value: 'run' }, { type: 'runMode', value: 'single' }, { type: 'runControl', value: 'run' },
      { type: 'micro', value: true }, { type: 'ja4', value: false }, { type: 'carryHigh', value: false },
      { type: 'ramClear' }, { type: 'ram', program: MONITOR_PROGRAM },
      { type: 'romDefault' }, { type: 'reset' },
    ],
    steps: [
      {
        title: '读监控程序并设置输入 KD=03H',
        detail: 'RAM 00H–0BH 已装入监控程序。[0AH]=05H 是加数；把数据开关 KD7–0 拨成 0000 0011（03H），作为 IN 指令的外设输入。',
        observe: '右侧“存储器”面板可核对：00:00 01:10 02:0A 03:20 04:0B 05:30 06:0B 07:40 08:00 09:00 0A:05 0B:00。',
        actions: [{ type: 'kd', value: 0x03 }],
        done: (s) => s.kd === 0x03 && s.ram[0x00] === 0x00 && s.ram[0x01] === 0x10 && s.ram[0x0a] === 0x05,
      },
      {
        title: '总清并执行 00H：P(4) 转入取指',
        detail: '编程=运行、SWC=SWA=1。按「总清」（μPC、PC 清零），再按一次启动运行：00H 微指令做 P(4) 判别，{1,1} 指向 01H。',
        observe: 'µPC=01H，PC=00H，微地址灯 LuA5–0 显示 000001。',
        actions: [{ type: 'prog', value: 'run' }, { type: 'runMode', value: 'single' }, { type: 'runControl', value: 'run' }, { type: 'swc', value: 1 }, { type: 'swa', value: 1 }, { type: 'reset' }, pulse],
        done: (s) => s.upc === 0x01 && s.pc === 0x00 && s.lastExecAddr === 0x00,
      },
      {
        title: '取指（2 个脉冲）：PC→AR，PC+1；RAM→IR；P(1) 译码',
        detail: '单步两次：01H 把 PC=00H 送 AR 并加 1；02H 读 RAM[00H]=00H 入 IR，并按 IR7–4=0 转向 09H（IN）。',
        observe: 'IR=00H，PC=01H，AR=00H，µPC=09H。',
        actions: [pulses(2)],
        done: (s) => s.upc === 0x09 && s.ir === 0x00 && s.pc === 0x01 && s.ar === 0x00,
      },
      {
        title: '执行 IN：KD → R0',
        detail: '单步一次：09H 微指令 B 字段选 SW→BUS，A 字段 LDR0 → U41 锁入 R0。',
        observe: 'R0=03H，µPC 回到 01H 取下一条指令。',
        actions: [pulse],
        done: (s) => s.upc === 0x01 && s.r0 === 0x03,
      },
      {
        title: '执行 ADD [0AH]（7 个脉冲）：R0 = 03H + 05H = 08H',
        detail: '取指 2 步后进入 03H：PC→AR/PC+1 → 读地址码 0AH 入 AR → 读 [0AH]=05H 入 DR2 → R0→DR1 → 74LS181 做 DR1+DR2 并写回 R0。',
        observe: 'R0=08H，DR2=05H，PC=03H，µPC=01H。',
        actions: [pulses(7)],
        done: (s) => s.upc === 0x01 && s.r0 === 0x08 && s.pc === 0x03 && s.dr2 === 0x05,
      },
      {
        title: '执行 STA [0BH]（5 个脉冲）：R0 存入 RAM[0BH]',
        detail: '取指 2 步（IR=20H → 0AH）；0AH 送 PC→AR/PC+1，0BH 读地址码 0BH 入 AR，0CH 令 ALU 取 R0 直通上总线且 WE=1，T4 写入 6264。',
        observe: 'RAM[0BH]=08H；PC=05H，µPC=01H。',
        actions: [pulses(5)],
        done: (s) => s.upc === 0x01 && s.ram[0x0b] === 0x08 && s.pc === 0x05,
      },
      {
        title: '执行 OUT [0BH]（6 个脉冲）：结果送数码管',
        detail: '取指 2 步（IR=30H → 0DH）；0DH→0EH 取地址 0BH 入 AR，0FH 读 RAM[0BH]=08H 入 DR1，10H 令 ALU 取 DR1 直通并 LOAD 锁入输出寄存器 U53。',
        observe: '两位数码管显示 08；PC=07H，µPC=01H。',
        actions: [pulses(6)],
        done: (s) => s.outLatch === 0x08 && s.upc === 0x01 && s.pc === 0x07,
      },
      {
        title: '执行 JMP [00H]（5 个脉冲）：回到入口',
        detail: '取指 2 步（IR=40H → 11H）；11H→12H 取地址码 00H 入 AR，13H 令 B 字段选 RAM→BUS，同时 C 字段 LD_PC 使 74LS161 并行装入 00H。',
        observe: 'PC=00H，µPC=01H，监控程序将从 IN 重新循环。',
        actions: [pulses(5)],
        done: (s) => s.pc === 0x00 && s.upc === 0x01 && s.outLatch === 0x08,
      },
      {
        title: '改为连续运行，观察整机循环',
        detail: '把「运行方式」拨到「连续」，再点示波器上方的「连续运行」按钮（或按 R）。系统会不断重复 IN→ADD→STA→OUT→JMP；可随时改 KD 观察数码管变化。',
        observe: '连续运行时，示波器 T1–T4 周期性出现，µPC 在 01H–13H 之间循环；OUT 后数码管保持 08 直到下一次 OUT。',
        actions: [{ type: 'runMode', value: 'continuous' }, { type: 'runControl', value: 'run' }],
        done: (s) => s.runMode === 'continuous',
      },
    ],
  },
  {
    id: 'lab8',
    num: 8,
    title: '带移位运算的模型机',
    short: '移位模型机',
    tag: '整机',
    duration: '约 10 分钟',
    goal: '在基本模型机上增加循环左移指令，观察最高位如何回到最低位。按表 3-6 和 74LS299 数据通路重建。',
    theory: [
      'JA6 选微控，JA4 接通，SWC、SWA 均为 1。主存从 00H 起依次为 00 50 20 0B 30 0B 40 00，执行 IN、ROL、STA、OUT、JMP。',
      '采用表 3-6 的 WE 修订版。50H 经 P(1) 选中 0DH，因此把 STA 的写操作移到 19H，07H 转入 19H。新指令经 0DH、1AH、1BH 完成装入、移位和回写。',
      '再次总清，任意改变 KD，运行至 OUT。比较输入与输出的一位循环左移关系。',
    ],
    preset: modelPreset(shiftRom(), SHIFT_PROGRAM),
    steps: [
      {
        title: 'IN 读入 B5H',
        detail: '置 KD=B5H，总清后发 5 个脉冲。前两拍从控制台进入取指，随后取出并执行 IN。',
        observe: 'R0=B5H，即 1011 0101。PC=01H。',
        actions: [{ type: 'kd', value: 0xb5 }, { type: 'reset' }, pulses(5)],
        done: s => s.ir === 0 && s.r0 === 0xb5 && s.pc === 1 && s.upc === 1,
      },
      {
        title: '取出 50H，将 R0 送入 74LS299',
        detail: '发 3 个脉冲。P(1) 分派到 0DH，S1S0=11，移位寄存器并行装入总线上的数据。',
        observe: 'IR=50H，299=B5H，下一微址为 1AH。',
        actions: [pulses(3)],
        done: s => s.ir === 0x50 && s.shift === 0xb5 && s.upc === 0x1a,
      },
      {
        title: '循环左移一位',
        detail: '发 1 个脉冲。S1S0=01、M=0，原 Q7 的 1 经串行输入回到 Q0。',
        observe: '1011 0101 变为 0110 1011。299=6BH，R0 仍为 B5H。',
        actions: [pulse],
        done: s => s.shift === 0x6b && s.r0 === 0xb5 && s.upc === 0x1b,
      },
      {
        title: '回写 R0 并存入 0BH',
        detail: '先发 1 个脉冲将移位器输出写入 R0，再发 5 个脉冲执行 STA。可在示波器的内存页核对 0BH。',
        observe: 'R0 和 RAM[0BH] 均为 6BH。',
        actions: [pulses(6)],
        done: s => s.r0 === 0x6b && s.ram[0x0b] === 0x6b && s.pc === 4 && s.upc === 1,
      },
      {
        title: 'OUT 显示结果，JMP 返回入口',
        detail: '发 6 个脉冲读出 0BH 并锁存到数码管，再发 4 个脉冲把 PC 置为 00H。',
        observe: '数码管显示 6B，下一条指令为 IN。',
        actions: [pulses(10)],
        done: s => s.outLatch === 0x6b && s.pc === 0 && s.upc === 1,
      },
    ],
  },
  {
    id: 'lab9',
    num: 9,
    title: '复杂模型机的设计与实现',
    short: '复杂模型机',
    tag: '整机',
    duration: '约 15 分钟',
    goal: '用三个工作寄存器做带进位加法、传送和移位，两次执行同一条条件转移。依据公开的实验九 .dvc 示例重建。',
    theory: [
      '程序为 44 46 98 81 F5 0C 00 51 60。前七字节取自 DvccSimulationEnvironment 的实验九示例，末尾追加 OUT R1 和停机，便于观察顺序执行的结果。',
      'IR 的低两位选择目的寄存器，IR3–2 选择源寄存器。ADC 通过 74LS181 做加法并锁存 CY、ZI。RLC 将原 CY 移入最低位，把原最高位送给 CY。',
      'P(1) 按操作码分派，P(2) 按 IR3–2 选择直接寻址操作。BZC 用 P(3) 测试 CY 或 ZI，任一个为 1 时转入 34H 装入 PC，否则执行 24H 顺序取指。',
    ],
    preset: modelPreset(complexRom(), COMPLEX_PROGRAM),
    steps: [
      {
        title: '两次 IN 分别写入 R0、R2',
        detail: '置 KD=35H，总清后发 5 个脉冲。改为 KD=4EH，再发 3 个脉冲。44H 和 46H 的低两位分别选中 R0、R2。',
        observe: 'R0=35H，R2=4EH，PC=02H。',
        actions: [{ type: 'kd', value: 0x35 }, { type: 'reset' }, pulses(5), { type: 'kd', value: 0x4e }, pulses(3)],
        done: s => s.r0 === 0x35 && s.r2 === 0x4e && s.pc === 2 && s.upc === 1,
      },
      {
        title: 'ADC 相加，MOV 复制到 R1',
        detail: '发 5 个脉冲执行 98H，将 R2 和 R0 分别送入 DR1、DR2，相加后写回 R0。再发 3 个脉冲执行 81H。',
        observe: '35H + 4EH = 83H，R0=R1=83H，CY=0。',
        actions: [pulses(8)],
        done: s => s.r0 === 0x83 && s.r1 === 0x83 && s.cy === 0 && s.pc === 4 && s.upc === 1,
      },
      {
        title: 'RLC 将最高位移入 CY',
        detail: '发 5 个脉冲执行 F5H。微地址 1FH、39H、3AH 依次装载 299、带进位左移、回写 R1。',
        observe: '83H 的最高位为 1，最低位补入原 CY 的 0，得到 R1=06H、CY=1。',
        actions: [pulses(5)],
        done: s => s.shift === 6 && s.r1 === 6 && s.cy === 1 && s.pc === 5 && s.upc === 1,
      },
      {
        title: 'BZC 条件成立，转回 00H',
        detail: '发 7 个脉冲。0CH 的低四位使 P(2) 转入 23H，P(3) 检测到 CY=1，执行 34H，将第二字节 00H 装入 PC。',
        observe: 'PC=00H，CY=1，第一轮的进位将参与下一次 ADC。',
        actions: [pulses(7)],
        done: s => s.lastExecAddr === 0x34 && s.pc === 0 && s.upc === 1 && s.cy === 1,
      },
      {
        title: '改变输入，验证 BZC 顺序执行',
        detail: '置 KD=02H，连续发 26 个脉冲。两次 IN 都读 02H，ADC 加上上一轮的进位得到 05H，左移后为 0AH。',
        observe: 'CY=ZI=0，转移测试进入 24H，PC=07H。',
        actions: [{ type: 'kd', value: 2 }, pulses(26)],
        done: s => s.lastExecAddr === 0x24 && s.r0 === 5 && s.r1 === 0x0a && s.pc === 7 && !s.cy && !s.zi,
      },
      {
        title: '输出 R1，观察停机微地址',
        detail: '发 3 个脉冲执行 OUT R1，再发 3 个脉冲执行 60H。此时微程序在 16H 自循环，继续单步也会停在该地址。',
        observe: '数码管显示 0A，PC=09H，μPC=16H。',
        actions: [pulses(6)],
        done: s => s.outLatch === 0x0a && s.pc === 9 && s.upc === 0x16 && s.lastExecAddr === 0x16,
      },
    ],
  },
]


function extPreset(rom: Uint32Array, program: Record<number, number>, chip: import('./sim/extensions').ExtChip, extra: LabAction[] = []): LabAction[] {
  return [
    ...mainReset,
    { type: 'lddr3', value: 0 }, { type: 'lddr4', value: 0 },
    { type: 'kd', value: 0 }, { type: 'ua', value: 0 }, { type: 'mk', value: 0 },
    { type: 'swc', value: 1 }, { type: 'swa', value: 1 },
    { type: 'prog', value: 'run' }, { type: 'runMode', value: 'single' }, { type: 'runControl', value: 'run' },
    { type: 'micro', value: true }, { type: 'ja4', value: true }, { type: 'carryHigh', value: false },
    { type: 'extChip', value: chip },
    { type: 'ramClear' }, { type: 'ram', program },
    { type: 'dvccRom', words: rom },
    { type: 'reset' },
    ...extra,
  ]
}

export const EXTENSION_LABS: Lab[] = [
  {
    id: 'lab10',
    num: 10,
    title: '扩展 8255 并行口',
    short: '8255 并行口',
    tag: '扩展',
    duration: '约 12 分钟',
    goal: '在复杂模型机上用 CIN/COUT 读写 8255：KD 开关作 A 口输入，显示灯作 B 口输出。',
    theory: [
      '表 3-10 在 C8JHE3 基础上增加 6 个微码字：1E/1F（PC→AR、PC+1 后转入端口读写分支）、37/39（RAM→BUS→AR 取端口地址 D）、38（[D]→R，B1B0=10 且 WE=0 时扩展口驱动内部总线）、3A（R→[D]，B1B0=10 且 WE=1 时写端口）。',
      'CIN D,R 机器码 `1110 00RR，D`，COUT R,D 为 `1111 00RR，D`（手册第 93–94 页）。C8JHE4 程序为 IN R0; COUT R0,[03]; CIN [00],R0; COUT R0,[01]; JMP 00H。',
      '程序先送控制字 90H（方式 0，A 口输入、B 口输出），然后从 A 口读入 KD 开关，写到 B 口显示。',
    ],
    notes: ['JP1 短路片选 8255CS；数据总线经 8 芯排线接 BUS1，KZ 提供 A0/A1/CS/RD/WR。', '本实验使用实验九的 C8JHE3 控存为基线，再覆盖表 3-10 的 6 个字（见 C8JHE4.txt）。'],
    preset: extPreset(ext8255Rom(), EXT8255_PROGRAM, '8255', [{ type: 'kd', value: 0x90 }]),
    steps: [
      {
        title: 'IN R0 读入控制字 90H',
        detail: 'KD 置 1001 0000（90H），总清后发 5 个脉冲：00H 控制台命令转入取指，取出 44H（IN 01,R0）并由 14H 微码把 KD 锁入 R0。',
        observe: 'R0=90H，IR=44H。',
        actions: [{ type: 'kd', value: 0x90 }, { type: 'reset' }, pulses(5)],
        done: (s) => s.r0 === 0x90 && s.ir === 0x44 && s.upc === 1,
      },
      {
        title: 'COUT R0,[03] 写入 8255 控制字',
        detail: '再发 5 个脉冲执行 F0 03：1F→39 取端口地址 03H 入 AR，3AH 把 R0 写入 8255 控制口。',
        observe: '8255 控制字=90H：方式 0，A 口输入，B 口输出。',
        actions: [pulses(5)],
        done: (s) => s.ext.p8255.control === 0x90 && s.ext.portAddr === 0x03,
      },
      {
        title: 'KD=3CH，CIN [00],R0 读 A 口',
        detail: '把 KD 改为 0011 1100（3CH），再发 5 个脉冲执行 E0 00：37 取端口 00H，38H 在 B1B0=10、WE=0 时让 8255 A 口数据上总线并锁入 R0。',
        observe: 'R0=3CH；8255 A 口输入直接取自 KD 开关 K13–K6。',
        actions: [{ type: 'kd', value: 0x3c }, pulses(5)],
        done: (s) => s.r0 === 0x3c && s.ext.lastOp === 'read' && s.ext.portAddr === 0x00,
      },
      {
        title: 'COUT R0,[01] 写 B 口，观察显示',
        detail: '再发 5 个脉冲执行 F0 01：R0 写入 8255 B 口，同时输出锁存器把同值送数码管。',
        observe: 'B 口输出=3CH，显示灯显示 3CH，与 KD 输入一致。',
        actions: [pulses(5)],
        done: (s) => s.ext.p8255.portB === 0x3c && s.outLatch === 0x3c,
      },
      {
        title: '改动 KD，验证输入随开关变化',
        detail: '把运行方式切到连续，或直接改 KD 后继续单步：程序会继续执行 JMP 00H 并循环。',
        observe: '任一 KD 值都会经 A 口读入并原样出现在 B 口。',
        actions: [{ type: 'kd', value: 0x81 }],
        done: (s) => s.ext.p8255.control === 0x90 && s.kd === 0x81,
      },
    ],
  },
  {
    id: 'lab11',
    num: 11,
    title: '扩展 8253 定时/计数器',
    short: '8253 方波',
    tag: '扩展',
    duration: '约 12 分钟',
    goal: '对 8253 写入控制字与计数初值，使通道 1 输出方式 3 方波。',
    theory: [
      '表 3-12 在 C8JHE3 上改写 8 个微码字：11H 为 CLR 微码入口（CLR R 机器码 0111 00RR），2C–2F 为 LDA 微码（LDA 00 M 00 rd + D），1F/39/3A 为 COUT 端口写。',
      'C8JHE5 程序：IN R0; COUT R0,[03]; CLR R0; LDA M,20H,R0; COUT R0,[01]; CLR R0; LDA M,21H,R0; COUT R0,[01]; JMP M,00H；20H=10H、21H=00H 是通道 1 的时间常数。',
      '控制字 76H = 01 11 011 0：选择通道 1、先低后高写 16 位初值、方式 3（方波）、二进制计数。初值 0010H=16，OUT1 方波周期为 16 个 CLK。',
    ],
    notes: ['手册第 98 页把 JMP M,00H 排印成 10 00，表 3-8 的直接寻址 JMP 应为 08 00；C8JHE5.txt 保留原书字节并加注。', 'CLK 接 J30(H24)；模拟器每发一个 T 周期脉冲给 8253 一个外部时钟计数。'],
    preset: extPreset(ext8253Rom(), EXT8253_PROGRAM, '8253', [{ type: 'kd', value: 0x76 }]),
    steps: [
      {
        title: 'IN R0 读入控制字 76H',
        detail: 'KD 置 0111 0110（76H），总清后发 5 个脉冲执行 IN R0。',
        observe: 'R0=76H。',
        actions: [{ type: 'extChip', value: '8253' }, { type: 'kd', value: 0x76 }, { type: 'reset' }, pulses(5)],
        done: (s) => s.r0 === 0x76 && s.ir === 0x44,
      },
      {
        title: 'COUT R0,[03] 写入 8253 控制口',
        detail: '再发 5 个脉冲执行 F0 03。',
        observe: '8253 通道 1 控制字=76H：方式 3、先低后高、二进制。',
        actions: [pulses(5)],
        done: (s) => s.ext.p8253.control[1] === 0x76,
      },
      {
        title: 'CLR R0 → LDA 20H → COUT R0,[01] 写入初值低字节 10H',
        detail: '继续发 15 个脉冲：70H 清 R0（11H 微码），10H 20H 从 20H 取 10H 装入 R0（2C–2F），F0 01 写入通道 1 低字节。',
        observe: '通道 1 重装值=0010H，计数初值 16。',
        actions: [pulses(15)],
        done: (s) => s.ext.p8253.reload[1] === 0x10 && s.r0 === 0x10,
      },
      {
        title: '高字节 00H 写入，OUT1 开始输出方波',
        detail: '发 12 个脉冲读完第二组 LDA/COUT：21H 单元为 00H，写高字节后计数初值生效。',
        observe: '控制字=76H、重装值=0010H；每 8 个 CLK 翻转一次输出。',
        actions: [pulses(12)],
        done: (s) => s.ext.p8253.reload[1] === 0x10 && s.ext.p8253.control[1] === 0x76,
      },
      {
        title: '观察 OUT1 电平随 CLK 翻转',
        detail: '继续发 11 个脉冲，使 CLK 计数回到 16 的整数倍（相位 0）；再发 8 个脉冲进入后半周期。',
        observe: 'OUT1 先为高电平（相位 0–7），随后变为低电平（相位 8–15），即 16 分频方波。',
        actions: [pulses(11)],
        done: (s) => s.ext.p8253.out[1] === 1,
      },
      {
        title: '后半周期：OUT1 变低',
        detail: '再发 8 个脉冲。',
        observe: 'OUT1=0；再过 8 个脉冲又会回到 1。',
        actions: [pulses(8)],
        done: (s) => s.ext.p8253.out[1] === 0,
      },
    ],
  },
  {
    id: 'lab12',
    num: 12,
    title: '扩展 ADC0809 模数转换',
    short: 'ADC0809 采样',
    tag: '扩展',
    duration: '约 10 分钟',
    goal: '对 ADC0809 通道 0 启动转换并把采样值读回模型机显示。',
    theory: [
      '实验十二直接使用实验十的 C8JHE4 微码：CIN/COUT 通过端口 00H 启动并读取 ADC0809，端口 01H 送显示。',
      '程序：IN R0（KD=00H 选通道 0）; COUT R0,[00] 启动转换; CIN [00],R0 读结果; COUT R0,[01] 显示; JMP 00H。',
      'DB1 电位器（模拟输入）决定采样值；因为采集时钟较慢，手册要求单步运行。',
    ],
    notes: ['0809CLK 接 J30(H24)；JP1 短路片选 0809CS；本模型用“模拟电位器”数值（0–255）表示输入电压。'],
    preset: extPreset(ext8255Rom(), ADC0809_PROGRAM, '0809', [{ type: 'kd', value: 0x00 }, { type: 'extAnalog', value: 0x80 }]),
    steps: [
      {
        title: 'IN R0 读入通道号 00H',
        detail: 'KD=00H 选择通道 0；总清后发 5 个脉冲执行 IN R0。',
        observe: 'R0=00H。',
        actions: [{ type: 'extAnalog', value: 0x80 }, { type: 'kd', value: 0x00 }, { type: 'reset' }, pulses(5)],
        done: (s) => s.r0 === 0x00 && s.ir === 0x44,
      },
      {
        title: 'COUT R0,[00] 启动通道 0 转换',
        detail: '再发 5 个脉冲执行 F0 00，把通道号写入 ADC0809 端口 00H。',
        observe: 'ADC 启动一次转换，采样值等于电位器电压 80H。',
        actions: [pulses(5)],
        done: (s) => s.ext.adc.started && s.ext.adc.channel === 0 && s.ext.adc.sample === 0x80,
      },
      {
        title: 'CIN [00],R0 读回采样值',
        detail: '再发 5 个脉冲执行 E0 00。',
        observe: 'R0=80H，对应电位器中间值。',
        actions: [pulses(5)],
        done: (s) => s.r0 === 0x80 && s.ext.lastOp === 'read',
      },
      {
        title: 'COUT R0,[01] 送数码管显示',
        detail: '再发 5 个脉冲执行 F0 01。',
        observe: '显示灯/数码管显示 80H。',
        actions: [pulses(5)],
        done: (s) => s.outLatch === 0x80,
      },
      {
        title: '调节电位器到 C0H，重新采样',
        detail: '把模拟电位器拨到 1100 0000（C0H），总清后连续发 20 个脉冲重跑程序。',
        observe: '读出并显示 C0H。',
        actions: [{ type: 'extAnalog', value: 0xc0 }, { type: 'reset' }, pulses(20)],
        done: (s) => s.ext.adc.sample === 0xc0 && s.outLatch === 0xc0,
      },
    ],
  },
  {
    id: 'lab13',
    num: 13,
    title: '扩展 DAC0832 数模转换',
    short: 'DAC0832 输出',
    tag: '扩展',
    duration: '约 8 分钟',
    goal: '把 8 位数字量经 DAC0832 转成模拟电压，验证 FFH≈5V、80H≈2.5V、00H≈0V。',
    theory: [
      '实验十三使用实验十的 C8JHE4 微码；程序 IN R0；COUT R0,[00]；JMP 00H 不断把 KD 开关值送 DAC。',
      'DAC0832 输入 FFH 时输出约 5V，80H 时约 2.5V，00H 为 0V（手册第 104 页只给出 FF→约 5V、80→约 0V 的粗略说明，本模型按 0–5V 线性换算并在界面上同时给出数字量与电压）。',
    ],
    notes: ['JP1 短路片选 0832CS；WB1 用于调节 0809/0832 基准电压。'],
    preset: extPreset(ext8255Rom(), DAC0832_PROGRAM, '0832', [{ type: 'kd', value: 0xff }]),
    steps: [
      {
        title: 'KD=FFH，IN R0 读入数字量',
        detail: '总清后发 5 个脉冲执行 IN R0。',
        observe: 'R0=FFH。',
        actions: [{ type: 'kd', value: 0xff }, { type: 'reset' }, pulses(5)],
        done: (s) => s.r0 === 0xff,
      },
      {
        title: 'COUT R0,[00] 送出 D/A 数据',
        detail: '再发 5 个脉冲执行 F0 00。',
        observe: 'DAC 数据=FFH，模拟电压约 5.00V。',
        actions: [pulses(5)],
        done: (s) => s.ext.dac.value === 0xff && s.ext.dac.voltage >= 4.9,
      },
      {
        title: '运行循环，确认 JMP 00H 回到入口',
        detail: '再发 6 个脉冲：08H 00H 把 PC 置回 00H。',
        observe: 'PC=00H、µPC=01H，可继续循环。',
        actions: [pulses(6)],
        done: (s) => s.pc === 0x00 && s.upc === 1,
      },
      {
        title: 'KD=80H，输出中间电压',
        detail: '改 KD=80H，总清后发 10 个脉冲。',
        observe: 'DAC 数据=80H，电压约 2.51V。',
        actions: [{ type: 'kd', value: 0x80 }, { type: 'reset' }, pulses(10)],
        done: (s) => s.ext.dac.value === 0x80 && s.ext.dac.voltage > 2.4 && s.ext.dac.voltage < 2.6,
      },
      {
        title: 'KD=00H，输出 0V',
        detail: '改 KD=00H，总清后发 10 个脉冲。',
        observe: 'DAC 数据=00H，电压 0V。',
        actions: [{ type: 'kd', value: 0x00 }, { type: 'reset' }, pulses(10)],
        done: (s) => s.ext.dac.value === 0x00 && s.ext.dac.voltage === 0,
      },
    ],
  },
  {
    id: 'lab14',
    num: 14,
    title: '双端口 RAM 读写',
    short: 'IDT7132',
    tag: '扩展',
    duration: '约 8 分钟',
    goal: '用左右两组端口读写同一片 IDT7132 双端口静态 RAM，理解共享存储与总线仲裁。',
    theory: [
      'IDT7132 是 2K×16 位高速双端口静态 RAM，有两组独立地址、数据与控制总线；两组同时访问同一单元时由片内仲裁逻辑让后访问方等待。',
      '实验箱只引出 XA0–XA7，本仿真按 256 字节建模。左端口控制 CE/WE/OE 接 K6/K7/K8，右端口接 K17/K16/K15，数据线 J5 接外部总线 EXJ2、J6 接 KBUS。',
      '手册步骤：先由左路写地址→写数据 0-1-0-1，再由右路 OE=0 读出；反之亦然。',
    ],
    notes: ['本模型用扩展端口动作直接模拟左右端口读写，保留跨端口可见性。'],
    preset: [
      ...manualPreset(),
      { type: 'extChip', value: '7132' },
    ],
    steps: [
      {
        title: '左端口写入 12H ← 5AH',
        detail: '左路 CE=0、WE=0 写脉冲写入地址 12H，数据来自外部总线 5AH。',
        observe: 'IDT7132 单元 [12H]=5AH。',
        actions: [{ type: 'dpWrite', side: 'L', addr: 0x12, value: 0x5a }],
        done: (s) => s.ext.dpram.mem[0x12] === 0x5a && s.ext.dpram.leftData === 0x5a,
      },
      {
        title: '右端口读出 12H',
        detail: '右路 CE=0、OE=0，从右端口读同一地址。',
        observe: '右端口数据=5AH，证明左右端口共享同一存储阵列。',
        actions: [{ type: 'dpRead', side: 'R', addr: 0x12 }],
        done: (s) => s.ext.dpram.rightData === 0x5a,
      },
      {
        title: '右端口改写 2AH ← C3H',
        detail: '右路 CE=0、WE=0 写入 C3H。',
        observe: '单元 [2AH]=C3H。',
        actions: [{ type: 'dpWrite', side: 'R', addr: 0x2a, value: 0xc3 }],
        done: (s) => s.ext.dpram.mem[0x2a] === 0xc3,
      },
      {
        title: '左端口读出 2AH',
        detail: '左路 OE=0 读出 2AH。',
        observe: '左端口数据=C3H，左右互通。',
        actions: [{ type: 'dpRead', side: 'L', addr: 0x2a }],
        done: (s) => s.ext.dpram.leftData === 0xc3,
      },
    ],
  },
  {
    id: 'lab15',
    num: 15,
    title: '大规模集成电路实验一：EPM240 可重构 ALU',
    short: 'EPM240 ALU',
    tag: '扩展',
    duration: '约 10 分钟',
    goal: '按手册第 108–109 页的 VHDL 理解并验证用 EPM240 替代 74LS181 的可重构运算器。',
    theory: [
      'VHDL 实体 alu：exin 8 位输入，lddr1/lddr2/alub 控制，kz 6 位功能选择；T4·lddr1 或 T4·lddr2 上升沿把 exin 分别锁入 A、B；alub=0 时输出 S，否则输出高阻 ZZZZZZZZ。',
      'kz=100101 → S=A+B；kz=000001 → S=A；kz=101010 → S=B；其它 kz 输出 0。',
      '接线：CJ7 接 BUS2(IN)，CJ8 接 EXJ2(OUT)，CJ5 接 JM3(KZ)，CJ6_0/1/2 接 ALUB/LDDR1/LDDR2，CJ6_7 接 TS4。',
    ],
    notes: ['KZ 与 74LS181 无关，是 EPM240 内部 VHDL 的自定义功能码；本实验用面板 UA5–0 作为 KZ 输入。'],
    preset: [...manualPreset(), { type: 'extChip', value: 'epm240' }],
    steps: [
      {
        title: 'KD=35H，T4 锁入 A 寄存器',
        detail: 'ALUB=1、SWB=0、KD=35H、LDDR1=1，按一次单脉冲：T4·lddr1 上升沿把 exin 锁入 EPM240 的 A。',
        observe: 'EPM240 A=35H。',
        actions: [m('ALUB', 1), m('AR', 1), m('SWB', 0), m('LDDR1', 1), m('LDDR2', 0), { type: 'kd', value: 0x35 }, pulse],
        done: (s) => s.ext.epm240.a === 0x35 && s.dr1 === 0x35,
      },
      {
        title: 'KD=48H，锁入 B 寄存器',
        detail: 'LDDR1=0、LDDR2=1、KD=48H，按一次单脉冲。',
        observe: 'EPM240 B=48H。',
        actions: [m('LDDR1', 0), m('LDDR2', 1), { type: 'kd', value: 0x48 }, pulse, m('LDDR2', 0)],
        done: (s) => s.ext.epm240.b === 0x48 && s.ext.epm240.a === 0x35,
      },
      {
        title: 'kz=100101：S=A+B=7DH',
        detail: 'SWB=1、ALUB=0、UA5–0=100101（100101B=25H），再发一次脉冲使 EPM240 按新 KZ 求值。',
        observe: 'EPM240 输出 S=7DH（35H+48H），进位 0。',
        actions: [m('SWB', 1), m('ALUB', 0), { type: 'ua', value: 0b100101 }, pulse],
        done: (s) => s.ext.epm240.s === 0x7d,
      },
      {
        title: 'kz=000001：S=A=35H',
        detail: 'UA5–0 拨 000001，再发一次脉冲。',
        observe: 'EPM240 输出 S=35H，即 A 直通。',
        actions: [{ type: 'ua', value: 0b000001 }, pulse],
        done: (s) => s.ext.epm240.s === 0x35,
      },
      {
        title: 'kz=101010：S=B=48H',
        detail: 'UA5–0 拨 101010，再发一次脉冲。',
        observe: 'EPM240 输出 S=48H，即 B 直通。',
        actions: [{ type: 'ua', value: 0b101010 }, pulse],
        done: (s) => s.ext.epm240.s === 0x48,
      },
      {
        title: 'alub=1：输出高阻',
        detail: '把 ALUB 拨回 1。',
        observe: 'VHDL 进入 else 分支 s<=ZZZZZZZZ，EPM240 不再驱动总线。',
        actions: [m('ALUB', 1)],
        done: (s) => s.main.ALUB === 1 && s.ext.epm240.s === 0x48,
      },
    ],
  },
  {
    id: 'lab16',
    num: 16,
    title: '大规模集成电路实验二：CPLD 8212 并行口',
    short: 'CPLD 8212',
    tag: '扩展',
    duration: '约 10 分钟',
    goal: '用 CPLD 实现的 8212 作为输出端口，执行新 OUT 指令把 KD 输入显示到 LZD15–8。',
    theory: [
      '8212 由 CPLD 描述：DI7–0 数据输入，DO7–0 数据输出，DS1/DS2 片选，MD 方式，STB 选通，CLR 清零。DS1=0 且 DS2=1 时芯片被选中；MD=1 时由 DS1-DS2 执行锁存，MD=0 时 STB=0 锁存。',
      '实验十六在实验七模型机上只改写表 3-14 的一个微码字：1FH=010207，即 OUT R（1111 00RR）把 RS 经总线写入 8212 输出口，B1B0=10、WE=1。',
      'C8JHE6 程序：44（IN 01,R0）；F0（OUT R0）；08 00（JMP 00H）。',
    ],
    notes: ['模拟器以 C8JHE3 控存为基线覆盖表 3-14，因为 44/F0/08 是复杂模型机指令编码；实际实验箱把该字写入实验七控存的 1FH 地址。', '接线：CJ7 接 KBUS1（输入），CJ8 接 EXJ2（输出），CJ6_0 接 Y2，CJ6_1 接 VCC，CJ6_2 接 GND，CJ6_3 接 WR，CJ6_7 接 CLR。'],
    preset: extPreset(out8212Rom(), OUT8212_PROGRAM, '8212', [{ type: 'kd', value: 0xa5 }]),
    steps: [
      {
        title: 'KD=A5H，IN R0 读入输入数据',
        detail: '总清后发 5 个脉冲执行 44H（IN 01,R0）。',
        observe: 'R0=A5H。',
        actions: [{ type: 'kd', value: 0xa5 }, { type: 'reset' }, pulses(5)],
        done: (s) => s.r0 === 0xa5 && s.ir === 0x44,
      },
      {
        title: 'OUT R0 写入 8212 输出锁存',
        detail: '再发 3 个脉冲执行 F0：1FH 用改写后的 010207 微码把 RS 送总线，B1B0=10/WE=1 在 T4 把数据锁入 8212。',
        observe: '8212 输出=A5H，LZD15–8 显示 A5H。',
        actions: [pulses(3)],
        done: (s) => s.ext.out8212 === 0xa5 && s.outLatch === 0xa5,
      },
      {
        title: 'JMP 00H 回到入口继续循环',
        detail: '再发 6 个脉冲执行 08 00。',
        observe: 'PC 回到 00H，程序不断把 KD 送到 8212。',
        actions: [pulses(6)],
        done: (s) => s.pc === 0x00,
      },
      {
        title: '改 KD=3CH，重新运行',
        detail: 'KD 置 3CH，总清后发 8 个脉冲。',
        observe: '8212 输出变为 3CH，与输入一致。',
        actions: [{ type: 'kd', value: 0x3c }, { type: 'reset' }, pulses(8)],
        done: (s) => s.ext.out8212 === 0x3c,
      },
    ],
  },
  {
    id: 'lab17',
    num: 17,
    title: '大规模集成电路实验三：RISC 处理器',
    short: 'RISC 处理器',
    tag: '扩展',
    duration: '约 12 分钟',
    goal: '运行 5 指令 RISC 监控程序，把 10H 单元的内容自己相加后送到 0AH，验证 9 个机器周期完成。',
    theory: [
      '五条指令：MOV 0000 RS RD、ADD 0001 RS RD、JMP 0010 RS、LOAD 0011 RD + A、STORE 0100 RS + A；寄存器编码 00=R0 01=R1 10=R2 11=AC。',
      '指令周期（图 3-25）：T1 PC→AR；T2 RAM→IR、PC+1；T3 单周期指令执行（MOV/ADD/JMP）；T4 双周期指令 PC→AR、PC+1；第二周期 T1 RAM→AR、T2 读/写主存。',
      '监控程序：LOAD R0,(10H); MOV R0,AC; ADD R0+AC→R0; STORE R0,(0AH); LOAD R0,(11H); JMP R0。10H=05H、11H=00H 时结果 0AH 单元=0AH，共 2+1+1+2+2+1=9 个机器周期；实验七同一任务需 34 个周期。',
    ],
    notes: ['这是独立于门级模型机的 CPLD 处理器模型：时钟与 RAM 仍由实验箱提供，其余全部由 CPLD 实现。'],
    preset: [
      ...manualPreset(),
      { type: 'riscLoad', program: { ...RISC_PROGRAM, 0x10: 0x05, 0x11: 0x00 } },
      { type: 'riscReset' },
    ],
    steps: [
      {
        title: '向 10H 写入 05H，PC 清零',
        detail: '监控程序在 00H–09H，10H 单元存放待加倍的数据（05H），11H=00H 是 JMP 的返回地址。',
        observe: 'PC=00H，RAM[10H]=05H。',
        actions: [{ type: 'riscLoad', program: { ...RISC_PROGRAM, 0x10: 0x05, 0x11: 0x00 } }, { type: 'riscReset' }],
        done: (s) => s.risc.pc === 0 && s.risc.ram[0x10] === 0x05,
      },
      {
        title: 'LOAD R0,(10H)：2 个机器周期',
        detail: '第一周期取操作码 30H，第二周期取地址 10H 并读主存到 R0。',
        observe: 'R0=05H，PC=02H，cycles=2。',
        actions: [{ type: 'riscStep', count: 2 }],
        done: (s) => s.risc.regs[0] === 0x05 && s.risc.cycles === 2 && s.risc.pc === 0x02,
      },
      {
        title: 'MOV R0,AC：1 个机器周期',
        detail: '02H 处 03H = 0000 00 11：R0→AC。',
        observe: 'AC=R0=05H，cycles=3。',
        actions: [{ type: 'riscStep', count: 1 }],
        done: (s) => s.risc.regs[3] === 0x05 && s.risc.cycles === 3,
      },
      {
        title: 'ADD R0+AC→R0：1 个机器周期',
        detail: '03H 处 10H = 0001 00 00：R0←R0+AC。',
        observe: 'R0=0AH，cycles=4。',
        actions: [{ type: 'riscStep', count: 1 }],
        done: (s) => s.risc.regs[0] === 0x0a && s.risc.cycles === 4,
      },
      {
        title: 'STORE R0,(0AH)：2 个机器周期',
        detail: '04H 处 40H/05H 0AH：把 R0 写入 0AH 单元。',
        observe: 'RAM[0AH]=0AH，cycles=6。',
        actions: [{ type: 'riscStep', count: 2 }],
        done: (s) => s.risc.ram[0x0a] === 0x0a && s.risc.cycles === 6,
      },
      {
        title: 'LOAD R0,(11H)：2 个机器周期',
        detail: '06H 处 30H/07H 11H：读入 11H 单元（00H）。',
        observe: 'R0=00H，cycles=8。',
        actions: [{ type: 'riscStep', count: 2 }],
        done: (s) => s.risc.regs[0] === 0x00 && s.risc.cycles === 8,
      },
      {
        title: 'JMP R0：1 个机器周期，回到 00H',
        detail: '08H 处 20H 10H（RS=00 即 R0）：PC←R0=00H。',
        observe: 'PC=00H，cycles=9 —— 整个监控程序 9 个机器周期。',
        actions: [{ type: 'riscStep', count: 1 }],
        done: (s) => s.risc.pc === 0 && s.risc.cycles === 9,
      },
    ],
  },
]
LABS.push(...EXTENSION_LABS)

export const SANDBOX_LAB: Lab = {
  id: 'sandbox',
  num: null,
  title: '自由实验台',
  short: '自由接线',
  tag: '自由',
  duration: '不限时',
  goal: '所有开关、跳线与微代码都可直接操作。用来验证自己的微程序、加法、存储器程序或故意制造总线冲突。',
  theory: [
    '在自由模式里没有自动步骤：拨动面板上的任意开关、KD/UA/MK 位、JA6 与编程开关，右侧实时显示网表寄存器与总线状态。',
    '“微程序”工作台可以修改 64×24 位控制存储器；修改后立即写入三片 28C16 仿真模型，单步或连续运行都会使用新微码。',
    '点击“电路与信号”可查看每个芯片的引脚电平、总线三态驱动器以及真实传播延迟下的 T1–T4 波形。',
  ],
  notes: ['提示：把 ALUB 与 SWB 同时置 0、KD 与 DR1 数值不同，可以看到总线竞争（X 态）与冲突告警。'],
  preset: [
    ...manualPreset({ SWB: 0, ALUB: 1 }),
    { type: 'ram', program: { 0x00: 0x11, 0x01: 0x22, 0x02: 0x33 } },
  ],
  steps: [],
}

export function getLab(id: string): Lab {
  return LABS.find((l) => l.id === id) ?? SANDBOX_LAB
}

export const ALL_LABS: Lab[] = [...LABS, SANDBOX_LAB]
