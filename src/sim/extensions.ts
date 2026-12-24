/**
 * 扩展实验区外设模型（实验十至十六）。
 *
 * 手册把 8255、8253、ADC0809、DAC0832、IDT7132 和 CPLD 8212/EPM240 放在
 * “外部扩展区”，由 8 芯排线接 BUS1、5 芯排线接 KZ 控制总线，片选由 JP1
 * 短路片选择。模型保留实验所需的行为边界：
 *   - 8255 方式 0：控制字、A 口输入（接 KD 开关）、B 口输出（接显示灯）
 *   - 8253 方式 3：控制字、通道 1 初值 16 分频方波
 *   - ADC0809：通道选择 + 模拟电位器采样值
 *   - DAC0832：8 位数据 → 0–5 V 输出
 *   - IDT7132：双端口 RAM（A0–A7 寻址 256 字节，左右端口独立访问）
 *   - 8212：8 位并行输出锁存
 *   - EPM240：实验十五 VHDL 中的 ALU（kz=100101 加、000001 取 A、101010 取 B）
 */

export type ExtChip = 'none' | '8255' | '8253' | '0809' | '0832' | '7132' | '8212' | 'epm240'

export const EXT_CHIPS: ExtChip[] = ['none', '8255', '8253', '0809', '0832', '7132', '8212', 'epm240']

export interface ExtSnapshot {
  chip: ExtChip
  analog: number
  portAddr: number | null
  lastOp: 'read' | 'write' | null
  p8255: { control: number; portA: number; portB: number; portC: number; mode: number }
  p8253: {
    control: [number, number, number]
    reload: [number, number, number]
    counter: [number, number, number]
    out: [0 | 1, 0 | 1, 0 | 1]
    clk: number
  }
  adc: { channel: number; sample: number; started: boolean; eoc: boolean }
  dac: { value: number; voltage: number }
  dpram: { leftData: number; rightData: number; contention: boolean; mem: number[] }
  out8212: number
  epm240: { a: number; b: number; kz: number; s: number; carry: 0 | 1 }
}

const hexByte = (v: number) => v & 0xff

export class Extensions {
  chip: ExtChip = 'none'
  analog = 0x80
  portAddr: number | null = null
  lastOp: 'read' | 'write' | null = null

  // 8255
  control = 0
  portA = 0
  portB = 0
  portC = 0

  // 8253
  control8253: [number, number, number] = [0, 0, 0]
  reload: [number, number, number] = [0, 0, 0]
  counter: [number, number, number] = [0, 0, 0]
  out8253: [0 | 1, 0 | 1, 0 | 1] = [0, 0, 0]
  clk = 0
  private writeLow = [true, true, true]
  private lowByte = [0, 0, 0]

  // ADC0809 / DAC0832
  adcChannel = 0
  adcSample = 0
  adcStarted = false
  dacValue = 0

  // IDT7132 dual-port RAM
  dpram = new Uint8Array(256)
  dpLeftData = 0
  dpRightData = 0
  dpContention = false

  // 8212
  out8212 = 0

  // EPM240 ALU
  epmA = 0
  epmB = 0
  epmKz = 0
  epmS = 0
  epmCarry: 0 | 1 = 0

  setChip(chip: ExtChip) {
    this.chip = chip
    this.portAddr = null
    this.lastOp = null
    this.resetChip()
  }

  resetChip() {
    this.control = 0
    this.portA = 0
    this.portB = 0
    this.portC = 0
    this.control8253 = [0, 0, 0]
    this.reload = [0, 0, 0]
    this.counter = [0, 0, 0]
    this.out8253 = [0, 0, 0]
    this.clk = 0
    this.writeLow = [true, true, true]
    this.adcChannel = 0
    this.adcSample = 0
    this.adcStarted = false
    this.dacValue = 0
    this.dpram.fill(0)
    this.dpLeftData = 0
    this.dpRightData = 0
    this.dpContention = false
    this.out8212 = 0
  }

  reset() {
    this.resetChip()
  }

  setAnalog(value: number) {
    this.analog = hexByte(value)
  }

  /** 组合读扩展端口：不产生副作用（可在网表求值里反复调用）。 */
  readPort(addr: number, kd: number): number {
    const a = addr & 0xff
    switch (this.chip) {
      case '8255': {
        const p = a & 3
        if (p === 0) {
          // 方式 0 下 A 口方向由控制字 bit4 决定：1=输入（接 KD 开关）
          return this.control & 0x10 ? hexByte(kd) : this.portA
        }
        if (p === 1) {
          // B 口：控制字 bit1=0 输出，锁存值；bit1=1 输入时取 KD
          return this.control & 0x02 ? hexByte(kd) : this.portB
        }
        if (p === 2) return this.portC
        return this.control
      }
      case '8253': {
        const c = a & 3
        if (c === 3) return this.control8253[2]
        return hexByte(this.counter[c])
      }
      case '0809':
        return a === 0 ? hexByte(this.adcStarted ? this.analog : this.adcSample) : 0
      case '0832':
        return this.dacValue
      case '8212':
        return this.out8212
      case '7132':
        return this.dpLeftData
      default:
        return 0
    }
  }

  /** 端口写（T4 上升沿写入一次）。 */
  writePort(addr: number, value: number, kd = 0) {
    const a = addr & 0xff
    const v = hexByte(value)
    this.portAddr = a
    this.lastOp = 'write'
    switch (this.chip) {
      case '8255': {
        const p = a & 3
        if (p === 3) {
          this.control = v
          if (v & 0x80) {
            this.portA = 0
            this.portB = 0
            this.portC = 0
          }
        } else if (p === 0) this.portA = v
        else if (p === 1) this.portB = v
        else this.portC = v
        break
      }
      case '8253': {
        const p = a & 3
        if (p === 3) {
          const ch = (v >> 6) & 3
          if (ch < 3) {
            this.control8253[ch] = v
            this.writeLow[ch] = true
            this.counter[ch] = 0
            this.out8253[ch] = 0
          }
        } else {
          const ch = p
          if (this.writeLow[ch]) {
            this.lowByte[ch] = v
            this.writeLow[ch] = false
            this.reload[ch] = (this.reload[ch] & 0xff00) | v
          } else {
            this.writeLow[ch] = true
            this.reload[ch] = ((v << 8) | this.lowByte[ch]) & 0xffff
            this.counter[ch] = this.reload[ch]
          }
        }
        break
      }
      case '0809': {
        if (a === 0) {
          this.adcChannel = v & 7
          // 启动一次转换：模拟电位器电压经通道选择后锁入结果寄存器
          this.adcSample = this.analog
          this.adcStarted = true
        }
        break
      }
      case '0832': {
        if (a === 0) this.dacValue = v
        break
      }
      case '8212': {
        this.out8212 = v
        break
      }
      case '7132': {
        this.dpLeftData = v
        break
      }
      case 'epm240': {
        break
      }
      default:
        break
    }
    void kd
  }

  /** 8253 外部时钟 H24 的上升沿计数：方式 3 方波，初值 16 → 8 个时钟翻转一次。 */
  tick(clocks = 1) {
    this.clk += clocks
    if (this.chip !== '8253') return
    for (let ch = 0; ch < 3; ch++) {
      const ctrl = this.control8253[ch]
      if (!ctrl) continue
      const mode = (ctrl >> 1) & 7
      const n = this.reload[ch]
      if (!n) {
        this.out8253[ch] = mode === 3 || mode === 2 ? 1 : 0
        continue
      }
      const phase = this.clk % n
      if (mode === 3) {
        // 方式 3：近似方波，前半周期高、后半周期低
        this.out8253[ch] = phase < Math.max(1, Math.floor(n / 2)) ? 1 : 0
      } else if (mode === 2) {
        this.out8253[ch] = phase === n - 1 ? 0 : 1
      } else {
        this.out8253[ch] = phase === n - 1 ? 0 : 1
      }
    }
  }

  /** 实验十四 双端口 RAM：左/右端口独立访问同一 256 字节阵列。 */
  dpWrite(side: 'L' | 'R', addr: number, value: number) {
    this.dpram[addr & 0xff] = hexByte(value)
    if (side === 'L') this.dpLeftData = hexByte(value)
    else this.dpRightData = hexByte(value)
  }

  dpRead(side: 'L' | 'R', addr: number): number {
    const v = this.dpram[addr & 0xff]
    if (side === 'L') this.dpLeftData = v
    else this.dpRightData = v
    return v
  }

  /** 实验十五 EPM240（VHDL alu 实体）：kz 选择功能，alub 低有效输出。 */
  epmLatchA(value: number) {
    this.epmA = hexByte(value)
  }

  epmLatchB(value: number) {
    this.epmB = hexByte(value)
  }

  private epmCompute(kz: number): { s: number; carry: 0 | 1 } {
    const a = this.epmA
    const b = this.epmB
    switch (kz & 0x3f) {
      case 0b100101: {
        const sum = a + b
        return { s: sum & 0xff, carry: sum > 0xff ? 1 : 0 }
      }
      case 0b000001:
        return { s: a, carry: 0 }
      case 0b101010:
        return { s: b, carry: 0 }
      default:
        return { s: 0, carry: 0 }
    }
  }

  epmEvaluate(kz: number, alub: number): number | null {
    this.epmKz = kz & 0x3f
    const { s, carry } = this.epmCompute(kz)
    this.epmS = s
    this.epmCarry = carry
    // VHDL: if alub='0' then s<=ss else s<="ZZZZZZZZ" -> alub=0 才输出
    return alub === 0 ? s : null
  }

  snapshot(): ExtSnapshot {
    return {
      chip: this.chip,
      analog: this.analog,
      portAddr: this.portAddr,
      lastOp: this.lastOp,
      p8255: {
        control: this.control,
        portA: this.portA,
        portB: this.portB,
        portC: this.portC,
        mode: (this.control >> 5) & 3,
      },
      p8253: {
        control: [...this.control8253] as [number, number, number],
        reload: [...this.reload] as [number, number, number],
        counter: [...this.counter] as [number, number, number],
        out: [...this.out8253] as [0 | 1, 0 | 1, 0 | 1],
        clk: this.clk,
      },
      adc: {
        channel: this.adcChannel,
        sample: this.adcSample,
        started: this.adcStarted,
        eoc: this.adcStarted,
      },
      dac: {
        value: this.dacValue,
        voltage: Math.round((this.dacValue / 255) * 500) / 100,
      },
      dpram: {
        leftData: this.dpLeftData,
        rightData: this.dpRightData,
        contention: this.dpContention,
        mem: Array.from(this.dpram.slice(0, 64)),
      },
      out8212: this.out8212,
      epm240: {
        a: this.epmA,
        b: this.epmB,
        kz: this.epmKz,
        s: this.epmS,
        carry: this.epmCarry,
      },
    }
  }
}
