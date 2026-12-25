import type { Lab, LabAction } from './labs'
import type { BoardSnapshot } from './sim/board'

export interface GuidePage {
  step: number
  action?: LabAction
  count: number
  setting: boolean
}

const settings = new Set(['main', 'lddr3', 'lddr4', 'kd', 'ua', 'mk', 'swc', 'swa', 'prog', 'runMode', 'runControl', 'micro', 'ja4', 'carryHigh', 'extAnalog', 'extChip'])

// Only omit switches already configured by the preset or a preceding instruction.
// Keep the same page numbers when students adjust the hardware or review a page.
export function guidePages(lab: Lab): GuidePage[] {
  const positions = new Map<string, unknown>()
  function alreadySet(action: LabAction) {
    if (!settings.has(action.type) || !('value' in action)) return false
    const key = action.type === 'main' ? action.name : action.type
    const previous = positions.get(key)
    positions.set(key, action.value)
    return previous === action.value
  }
  lab.preset.forEach(alreadySet)
  const pages: GuidePage[] = []
  lab.steps.forEach(({ actions }, step) => {
    for (const action of actions) {
      if (alreadySet(action)) continue
      const count = action.type === 'pulses' || action.type === 'riscStep' ? action.count : 1
      pages.push({ step, action, count, setting: settings.has(action.type) })
    }
    pages.push({ step, count: 0, setting: false })
  })
  return pages
}

export function pageReady(page: GuidePage, snapshot: BoardSnapshot, count: number) {
  if (!page.action) return false
  return page.setting ? settingMatches(page.action, snapshot) : count >= page.count
}

const binary = (value: number, length: number) => value.toString(2).padStart(length, '0')
const hex = (value: number, length = 2) => value.toString(16).toUpperCase().padStart(length, '0') + 'H'

export function actionControls(action: LabAction): string[] {
  switch (action.type) {
    case 'main': return ['main:' + action.name]
    case 'kd': case 'ua': case 'mk': return Array.from({ length: action.type === 'kd' ? 8 : action.type === 'ua' ? 6 : 24 }, (_, index) => action.type + ':' + index)
    case 'lddr3': return ['lddr:3']
    case 'lddr4': return ['lddr:4']
    case 'swc': case 'swa': return [action.type]
    case 'prog': return ['prog:select']
    case 'runMode': return ['run:mode']
    case 'runControl': return ['run:control']
    case 'micro': return ['ja6']
    case 'ja4': return ['ja4']
    case 'carryHigh': return ['j27', 'j28']
    case 'pulse': case 'pulses': return ['pulse:manual']
    case 'reset': return ['reset:button']
    default: return []
  }
}

export function settingMatches(action: LabAction, snap: BoardSnapshot): boolean {
  switch (action.type) {
    case 'main': return snap.main[action.name] === action.value
    case 'kd': case 'ua': case 'mk': case 'swc': case 'swa': case 'lddr3': case 'lddr4': return snap[action.type] === action.value
    case 'prog': return snap.progMode === action.value
    case 'runMode': return snap.runMode === action.value
    case 'runControl': return snap.runControl === action.value
    case 'micro': return snap.selMicro === action.value
    case 'ja4': return snap.ja4 === action.value
    case 'carryHigh': return snap.carryHigh === action.value
    case 'extChip': return snap.ext.chip === action.value
    case 'extAnalog': return snap.ext.analog === action.value
    default: return false
  }
}

export function actionTeaching(action: LabAction): { label: string; value: string; help: string } {
  switch (action.type) {
    case 'main': {
      const help: Record<string, string[]> = {
        SWB: ['让 KD 开关上的数据进入总线', '关闭 KD 到总线的通路'],
        ALUB: ['让运算器的结果进入总线', '关闭运算器到总线的通路'],
        '299B': ['让移位寄存器的数据进入总线', '关闭移位寄存器到总线的通路'],
        LDDR1: ['本次脉冲保持 DR1', '让 DR1 在脉冲到来时记住总线数据'],
        LDDR2: ['本次脉冲保持 DR2', '让 DR2 在脉冲到来时记住总线数据'],
        LDAR: ['保持已经选好的内存地址', '让地址寄存器在脉冲到来时记住地址'],
        CE: ['选中内存芯片', '关闭内存芯片的总线输出'],
        WE: ['选择读取内存', '选择写入内存'],
        AR: ['允许记录运算进位', '关闭进位记录'],
        LOAD: ['保持数码管显示', '让输出寄存器接收总线数据'],
        PCB: ['让程序计数器的地址进入总线', '关闭程序计数器到总线的通路'],
        LDPC: ['保持程序计数器', '允许装入程序地址'],
      }
      return { label: action.name, value: String(action.value), help: help[action.name]?.[action.value] ?? '按实验要求设置此控制信号' }
    }
    case 'kd': return { label: 'KD 数据输入', value: hex(action.value), help: '二进制 ' + binary(action.value, 8) + '，从左到右对应 KD7 至 KD0' }
    case 'ua': return { label: 'UA 功能 / 地址', value: binary(action.value, 6), help: '从左到右对应 UA5 至 UA0，十六进制为 ' + hex(action.value) }
    case 'mk': return { label: 'MK 微指令', value: hex(action.value, 6), help: '24 个开关共同组成一条微指令，MK24 为最高位' }
    case 'lddr3': case 'lddr4': return { label: action.type.toUpperCase(), value: String(action.value), help: action.value ? '让高字节寄存器在脉冲到来时接收数据' : '保持高字节寄存器的数据' }
    case 'micro': return { label: 'JA6 控制源', value: action.value ? '微控' : '手控', help: action.value ? '由控存里的微指令控制数据流动' : '由面板上的开关控制数据流动' }
    case 'ja4': return { label: 'JA4 移位输出', value: action.value ? '接通' : '断开', help: '决定移位器是否连接到输出通路' }
    case 'carryHigh': return { label: '16 位进位级联', value: action.value ? '接通' : '断开', help: '接通后，低 8 位的进位会传给高 8 位' }
    case 'prog': return { label: '编程开关', value: { run: '运行', read: '读', write: '写' }[action.value], help: '选择执行微程序、查看控存或写入控存' }
    case 'runMode': return { label: '运行方式', value: action.value === 'single' ? '单步' : '连续', help: '单步每次走一个微周期，连续方式可自动重复' }
    case 'runControl': return { label: '运行控制', value: action.value === 'run' ? '运行' : '停止', help: '运行位置允许时钟脉冲生效' }
    case 'swc': case 'swa': return { label: action.type.toUpperCase(), value: String(action.value), help: '与另一个控制台开关一起决定微程序的入口' }
    case 'extChip': return { label: '扩展芯片', value: action.value, help: '把本实验需要的外设接到扩展端口' }
    case 'extAnalog': return { label: '模拟电位器', value: hex(action.value), help: '设置模拟输入量，范围为 0 至 255' }
    case 'reset': return { label: '按一次总清', value: '复位', help: '把寄存器和程序起点清零，随后从初始地址开始运行' }
    case 'pulse': case 'pulses': return { label: '发送时钟脉冲', value: action.type === 'pulse' ? '1 次' : action.count + ' 次', help: '每个脉冲完整运行 T1 至 T4，让已设置好的数据传送生效' }
    case 'riscStep': return { label: '运行 RISC 机器周期', value: action.count + ' 次', help: '按处理器的取指和执行时序逐周期前进' }
    case 'riscReset': return { label: 'RISC 复位', value: 'PC = 00H', help: '把独立 RISC 处理器恢复到程序起点' }
    case 'dpWrite': return { label: (action.side === 'L' ? '左' : '右') + '端口写入', value: '[' + hex(action.addr) + '] ← ' + hex(action.value), help: '在共享存储阵列中，按地址保存这个数据' }
    case 'dpRead': return { label: (action.side === 'L' ? '左' : '右') + '端口读取', value: '[' + hex(action.addr) + ']', help: '通过这个端口读取同一片存储阵列' }
    case 'runUntilOutput': return { label: '运行到输出', value: 'OUT', help: '逐周期执行，直到程序把结果锁存到数码管' }
    case 'ram': case 'riscLoad': return { label: '装入实验程序', value: '主存', help: '将本实验的指令和数据装入指定内存地址' }
    case 'ramClear': return { label: '清空主存', value: '00H', help: '把内存单元恢复为零' }
    case 'rom': return { label: '写入一条微指令', value: '[' + hex(action.addr) + '] ← ' + hex(action.word, 6), help: '微指令规定一个微周期里哪些数据通路接通' }
    case 'dvccRom': case 'romDefault': return { label: '装入微程序', value: '控存', help: '准备模型机执行各条指令需要的控制信号' }
  }
}
