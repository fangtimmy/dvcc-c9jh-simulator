import { describe, expect, it } from 'vitest'
import { Board } from './board'
import { SAMPLE_WORD, decodeMicro, encodeMicro, microToHex, MONITOR_PROGRAM } from './microcode'

function setupManual(): Board {
  const b = new Board()
  b.setMicroMode(false)
  b.setJa4(false)
  b.setCarryHigh(false)
  b.reset()
  return b
}

function setupMicro(): Board {
  const b = new Board()
  b.loadDefaultRom()
  b.clearRam()
  b.setMicroMode(true)
  b.setProgMode('run')
  b.setRunMode('single')
  b.setRunControl('run')
  b.setJa4(false)
  b.setCarryHigh(false)
  b.reset()
  return b
}

describe('24-bit microinstruction codec', () => {
  it('round-trips a sample word', () => {
    const w = encodeMicro({ s3: 1, s2: 0, s1: 0, s0: 1, m: 0, cn: 1, we: 0, b1: 0, b0: 0, a: 1, b: 5, c: 0, ua: 2 })
    expect(microToHex(w)).toHaveLength(6)
    const f = decodeMicro(w)
    expect([f.s3, f.s2, f.s1, f.s0, f.m, f.cn].join('')).toBe('100101')
    expect([f.a, f.b, f.c, f.ua]).toEqual([1, 5, 0, 2])
  })
})

describe('实验一：8 位 ALU 手动数据通路', () => {
  it('loads DR1/DR2 from KD switches and computes through 74LS181 pair', () => {
    const b = setupManual()
    b.setMainSwitch('CE', 1)
    b.setMainSwitch('AR', 1)
    b.setMainSwitch('ALUB', 1)
    b.setMainSwitch('SWB', 0)
    b.setMainSwitch('LDDR1', 1)
    b.setKd(0x35)
    b.pulse()
    expect(b.snapshot().dr1).toBe(0x35)

    b.setMainSwitch('LDDR1', 0)
    b.setMainSwitch('LDDR2', 1)
    b.setKd(0x48)
    b.pulse()
    expect(b.snapshot().dr2).toBe(0x48)

    b.setMainSwitch('SWB', 1)
    b.setMainSwitch('LDDR2', 0)
    b.setMainSwitch('ALUB', 0)
    b.setUa(0b100101) // S=1001 M=0 CN=1 → A+B
    let s = b.snapshot()
    expect(s.busLow.value).toBe(0x7d)
    expect(s.aluF).toBe(0x7d)
    expect(s.drivers.alu).toBe(true)
    expect(s.drivers.conflict).toBe(false)

    b.setUa(0b111111) // S=F M=1 → A
    expect(b.snapshot().busLow.value).toBe(0x35)
    b.setUa(0b101011) // S=A M=1 → B
    expect(b.snapshot().busLow.value).toBe(0x48)
  })

  it('detects electrical bus contention when two transceivers drive different values', () => {
    const b = setupManual()
    b.setMainSwitch('ALUB', 1)
    b.setMainSwitch('SWB', 0)
    b.setMainSwitch('LDDR1', 1)
    b.setKd(0x35)
    b.pulse()
    b.setMainSwitch('LDDR1', 0)
    b.setMainSwitch('ALUB', 0)
    b.setKd(0x48)
    b.setUa(0b111111) // ALU passes DR1 = 35, switches drive 48
    const s = b.snapshot()
    expect(s.drivers.conflict).toBe(true)
    expect(s.busLow.unknown).toBe(true)
  })
})

describe('实验二：进位控制与 CY 反馈', () => {
  it('latches carry, feeds CY back into ALU CN, and clears via A+1', () => {
    const b = setupManual()
    b.setMainSwitch('CE', 1)
    b.setMainSwitch('ALUB', 1)
    b.setMainSwitch('SWB', 0)
    b.setMainSwitch('LDDR1', 1)
    b.setKd(0x55)
    b.pulse()
    b.setMainSwitch('LDDR1', 0)
    b.setMainSwitch('LDDR2', 1)
    b.setKd(0xaa)
    b.pulse()
    b.setMainSwitch('LDDR2', 0)
    b.setMainSwitch('SWB', 1)
    b.setMainSwitch('ALUB', 0)
    b.setMainSwitch('AR', 0)

    // clear carry with S=0000, M=0, CN=1: 55 + 0 + 1 = 56 → CY=0
    b.setUa(0b000001)
    b.pulse()
    expect(b.snapshot().cy).toBe(0)

    // 55 + AA + 1 = 100 → ALU=00, CY=1
    b.setUa(0b100100) // S=1001, M=0, CN=0
    let s = b.snapshot()
    expect(s.busLow.value).toBe(0x00)
    expect(s.cy).toBe(0)
    b.pulse()
    s = b.snapshot()
    expect(s.busLow.value).toBe(0x00)
    expect(s.cy).toBe(1)

    // CY=1 now overrides CN: even with CN=1, carry-in stays 1 → ALU=00
    b.setUa(0b100101) // S=1001, M=0, CN=1
    s = b.snapshot()
    expect(s.busLow.value).toBe(0x00)
    b.pulse()
    expect(b.snapshot().cy).toBe(1)

    // clear again via A+1: 55+1=56 no carry
    b.setUa(0b000001)
    b.pulse()
    expect(b.snapshot().cy).toBe(0)
  })
})

describe('实验三：16 位级联 ALU', () => {
  it('cascades low CN4 into high byte and propagates carry across 16 bits', () => {
    const b = setupManual()
    b.setCarryHigh(true)
    b.setJa4(false)
    b.setMainSwitch('CE', 1)
    b.setMainSwitch('AR', 1)
    b.setMainSwitch('ALUB', 1)
    b.setMainSwitch('SWB', 0)

    const load = (reg: 'LDDR1' | 'LDDR2' | 'LDDR3' | 'LDDR4', value: number) => {
      for (const k of ['LDDR1', 'LDDR2'] as const) b.setMainSwitch(k, 0)
      b.setLddr3(0)
      b.setLddr4(0)
      b.setKd(value)
      if (reg === 'LDDR3') b.setLddr3(1)
      else if (reg === 'LDDR4') b.setLddr4(1)
      else b.setMainSwitch(reg, 1)
      b.pulse()
    }

    load('LDDR1', 0x12ff)
    load('LDDR3', 0x0012)
    load('LDDR2', 0x5601)
    load('LDDR4', 0x0056)
    b.setMainSwitch('LDDR1', 0)
    b.setMainSwitch('LDDR2', 0)
    b.setLddr3(0)
    b.setLddr4(0)
    b.setMainSwitch('SWB', 1)
    b.setMainSwitch('ALUB', 0)
    b.setUa(0b100101) // S=1001 M=0 CN=1

    const s = b.snapshot()
    expect(s.dr3).toBe(0x12)
    expect(s.dr4).toBe(0x56)
    expect(s.aluFHigh).toBe(0x69)
    expect(s.aluF).toBe(0x00)
    expect(s.busLow.value).toBe(0x00)
    expect(s.busHigh.value).toBe(0x69)
    expect(s.highDrivers.alu).toBe(true)
  })
})

describe('实验四：74LS299 移位寄存器', () => {
  it('loads from switches, tri-states onto bus, shifts and rotates', () => {
    const b = setupManual()
    b.setJa4(true)
    b.setMainSwitch('CE', 1)
    b.setMainSwitch('ALUB', 1)
    b.setMainSwitch('SWB', 0)
    b.setMainSwitch('299B', 1)
    b.setKd(0xb5)
    b.setUa(0b001100) // S1=1,S0=1 load
    b.pulse()
    expect(b.snapshot().shift).toBe(0xb5)

    b.setMainSwitch('SWB', 1)
    b.setMainSwitch('299B', 0)
    expect(b.snapshot().busLow.value).toBe(0xb5)

    b.setUa(0b000100) // S1=0,S0=1,M=0 shift toward Q7
    b.pulse()
    let s = b.snapshot()
    expect(s.shift).toBe(0x6a)
    expect(s.busLow.value).toBe(0x6a)

    b.setUa(0b000110) // M=1 shift toward Q0
    b.pulse()
    expect(b.snapshot().shift).toBe(0x35)

    // reload 0xB5, then rotate left
    b.setMainSwitch('SWB', 0)
    b.setMainSwitch('299B', 1)
    b.setKd(0xb5)
    b.setUa(0b001100)
    b.pulse()
    b.setMainSwitch('SWB', 1)
    b.setMainSwitch('299B', 0)
    b.setUa(0b001000) // S1=1,S0=0,M=0 rotate toward Q7
    b.pulse()
    s = b.snapshot()
    expect(s.shift).toBe(0x6b)
    expect(s.busLow.value).toBe(0x6b)
  })
})

describe('实验五：6264 存储器手动读写', () => {
  it('latches AR on T3 and writes/reads through real 6264 pins', () => {
    const b = setupManual()
    b.setMainSwitch('ALUB', 1)
    b.setMainSwitch('SWB', 0)
    b.setMainSwitch('CE', 1)
    b.setMainSwitch('WE', 0)
    b.setMainSwitch('LDAR', 0)
    b.setKd(0x00)
    b.setMainSwitch('LDAR', 1)
    b.pulse()
    expect(b.snapshot().ar).toBe(0)
    expect(b.snapshot().main.LDAR).toBe(1)

    b.setMainSwitch('LDAR', 0)
    b.setMainSwitch('CE', 0)
    b.setMainSwitch('WE', 1)
    b.setKd(0x11)
    b.pulse()
    expect(b.readRam(0)).toBe(0x11)

    b.setMainSwitch('CE', 1)
    b.setMainSwitch('WE', 0)
    b.setMainSwitch('SWB', 0)
    b.setMainSwitch('LDAR', 1)
    b.setKd(0x00)
    b.pulse()
    b.setMainSwitch('LDAR', 0)
    b.setMainSwitch('SWB', 1)
    b.setMainSwitch('CE', 0)
    const s = b.snapshot()
    expect(s.busLow.value).toBe(0x11)
    expect(s.drivers.ram).toBe(true)
    expect(s.drivers.conflict).toBe(false)
  })
})

describe('实验六：微程序写入 / 读出 / 单步 / 控制台读内存', () => {
  it('programs an EEPROM word through MK switches, reads it back, and runs console read loop', () => {
    const b = setupMicro()
    b.loadRam({ 0x00: 0x11, 0x01: 0x22 })
    b.setProgMode('write')
    b.setRunMode('single')
    b.setRunControl('run')
    b.setUa(0x14)
    b.setMk(SAMPLE_WORD)
    b.pulse()
    expect(b.readRom(0x14)).toBe(SAMPLE_WORD)

    b.setProgMode('read')
    b.setUa(0x14)
    b.pulse()
    let s = b.snapshot()
    expect(s.mir).toBe(SAMPLE_WORD)
    expect(s.lastExecAddr).toBe(0x14)
    expect(s.upc).toBe(0) // µPC does not advance when reading/writing

    b.setProgMode('run')
    b.setSwc(0)
    b.setSwa(0)
    b.reset()
    b.pulse() // 00: P4 → 18 (read memory)
    s = b.snapshot()
    expect(s.upc).toBe(0x18)
    b.pulse() // 18: PC→AR, PC+1
    s = b.snapshot()
    expect(s.upc).toBe(0x19)
    expect(s.ar).toBe(0x00)
    expect(s.pc).toBe(0x01)
    b.pulse() // 19: RAM→DR1
    s = b.snapshot()
    expect(s.dr1).toBe(0x11)
    expect(s.upc).toBe(0x1a)
    b.pulse() // 1A: DR1→LED
    s = b.snapshot()
    expect(s.outLatch).toBe(0x11)
    expect(s.upc).toBe(0x18)
    // one more full loop reads 0x22
    b.runCycles(3)
    s = b.snapshot()
    expect(s.outLatch).toBe(0x22)
    expect(s.pc).toBe(0x02)
    expect(s.ar).toBe(0x01)
  })
})

describe('实验七：基本模型机监控程序', () => {
  it('runs IN → ADD [0A] → STA [0B] → OUT [0B] → JMP 00 end-to-end', () => {
    const b = setupMicro()
    b.loadRam(MONITOR_PROGRAM)
    b.setKd(0x03)
    b.setSwc(1)
    b.setSwa(1)
    b.reset()
    expect(b.snapshot().upc).toBe(0)
    b.pulse() // 00: P4 → 01
    let s = b.snapshot()
    expect(s.upc).toBe(0x01)
    expect(s.pc).toBe(0)

    b.runUntilOutput(80)
    s = b.snapshot()
    expect(s.r0).toBe(0x08)
    expect(s.ram[0x0b]).toBe(0x08)
    expect(s.outLatch).toBe(0x08)
    expect(s.upc).toBe(0x01)
    expect(s.pc).toBe(0x07)
    expect(s.loadCount).toBe(1)

    // fetch JMP [00] and execute JMP → PC = 0
    b.runCycles(5) // 01,02,11,12,13 → JMP 完成，下一 µPC=01
    s = b.snapshot()
    expect(s.pc).toBe(0x00)
    expect(s.upc).toBe(0x01)
    expect(s.outLatch).toBe(0x08)

    // second pass: IN reloads KD=0x03, ADD adds 05 again → 08, stable loop
    b.setKd(0x04)
    b.runUntilOutput(80)
    s = b.snapshot()
    expect(s.r0).toBe(0x09)
    expect(s.ram[0x0b]).toBe(0x09)
    expect(s.outLatch).toBe(0x09)
  })
})
