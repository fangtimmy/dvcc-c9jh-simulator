/**
 * 实验十七：基于 RISC 处理器的实验计算机（手册第 114–118 页）。
 *
 * 五条指令，双周期 LOAD/STORE：
 *   MOV   0000 RS RD    RD ← RS
 *   ADD   0001 RS RD    RD ← RS + AC（监控程序用 R0+AC→R0）
 *   JMP   0010 RS       PC ← RS
 *   LOAD  0011 RD  A    RD ← (A)
 *   STORE 0100 RS  A    (A) ← RS
 * RS/RD：00=R0 01=R1 10=R2 11=AC
 *
 * 指令周期按图 3-25（第 116 页）：
 *   T1 PC→AR；T2 RAM→IR, PC+1
 *   T3 单周期指令执行（MOV/ADD/JMP）
 *   T4 双周期指令 PC→AR, PC+1；下一周期 T1 RAM→AR；T2 读/写主存
 */

export interface RiscSnapshot {
  pc: number
  ir: number
  ar: number
  regs: [number, number, number, number]
  phase: 'T1' | 'T2' | 'T3' | 'T4'
  cycles: number
  secondCycle: boolean
  lastOp: string
  ram: number[]
}

const REG_NAMES = ['R0', 'R1', 'R2', 'AC']

export class Risc {
  ram = new Uint8Array(256)
  regs = new Uint8Array(4)
  pc = 0
  ir = 0
  ar = 0
  phase: 'T1' | 'T2' | 'T3' | 'T4' = 'T1'
  cycles = 0
  secondCycle = false
  lastOp = ''

  load(program: Record<number, number>) {
    for (const [addr, value] of Object.entries(program)) this.ram[Number(addr) & 0xff] = value & 0xff
  }

  reset() {
    this.pc = 0
    this.ir = 0
    this.ar = 0
    this.regs.fill(0)
    this.phase = 'T1'
    this.cycles = 0
    this.secondCycle = false
    this.lastOp = ''
  }

  opName(ir: number): string {
    const op = (ir >>> 4) & 0xf
    return ['MOV', 'ADD', 'JMP', 'LOAD', 'STORE'][op] ?? `?${op}`
  }

  /** 推进一步 T 状态；T4 结束时周期计数并回到 T1。 */
  stepT() {
    const op = (this.ir >>> 4) & 0xf
    const rs = (this.ir >>> 2) & 3
    const rd = this.ir & 3
    if (this.phase === 'T1') {
      if (this.secondCycle) {
        // 双周期指令第二周期：RAM→AR（取直接地址 A）
        this.ar = this.ram[this.ar]
      } else {
        this.ar = this.pc
      }
      this.phase = 'T2'
      return
    }
    if (this.phase === 'T2') {
      if (this.secondCycle) {
        if (op === 0x3) {
          this.regs[rd] = this.ram[this.ar]
          this.lastOp = `LOAD ${REG_NAMES[rd]} ← (${this.ar.toString(16).toUpperCase().padStart(2, '0')}H)=${this.ram[this.ar].toString(16).toUpperCase().padStart(2, '0')}`
        } else if (op === 0x4) {
          this.ram[this.ar] = this.regs[rs]
          this.lastOp = `STORE (${this.ar.toString(16).toUpperCase().padStart(2, '0')}H) ← ${REG_NAMES[rs]}`
        }
      } else {
        this.ir = this.ram[this.ar]
        this.pc = (this.pc + 1) & 0xff
        this.lastOp = `${this.opName(this.ir)} (${this.ir.toString(16).toUpperCase().padStart(2, '0')}H)`
      }
      this.phase = 'T3'
      return
    }
    if (this.phase === 'T3') {
      if (!this.secondCycle) {
        if (op === 0x0) {
          this.regs[rd] = this.regs[rs]
        } else if (op === 0x1) {
          const sum = this.regs[rs] + this.regs[3]
          this.regs[rd] = sum & 0xff
        } else if (op === 0x2) {
          this.pc = this.regs[rs]
        }
      }
      this.phase = 'T4'
      return
    }
    // T4：每个 T 状态序列结束都计 1 个机器周期；LOAD/STORE 在此进入第二周期
    if (!this.secondCycle && (op === 0x3 || op === 0x4)) {
      // 双周期指令：PC→AR, PC+1
      this.ar = this.pc
      this.pc = (this.pc + 1) & 0xff
      this.secondCycle = true
    } else {
      this.secondCycle = false
    }
    this.cycles += 1
    this.phase = 'T1'
  }

  stepCycles(count: number) {
    for (let i = 0; i < count; i++) {
      const target = this.cycles + 1
      let guard = 0
      while (this.cycles < target && guard++ < 16) this.stepT()
    }
  }

  snapshot(): RiscSnapshot {
    return {
      pc: this.pc,
      ir: this.ir,
      ar: this.ar,
      regs: [...this.regs] as [number, number, number, number],
      phase: this.phase,
      cycles: this.cycles,
      secondCycle: this.secondCycle,
      lastOp: this.lastOp,
      ram: Array.from(this.ram.slice(0, 32)),
    }
  }
}
