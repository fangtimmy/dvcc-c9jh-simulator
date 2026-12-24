/**
 * DVCC-2012 microinstruction word (24 bits), reconstructed from 表 3-6.
 *
 *  23..15  S3 S2 S1 S0  M  CN  WE  B1 B0      (9 direct control bits)
 *  14..12  A field  — destination latch loaded from the bus at T4
 *  11..9   B field  — bus source
 *  8..6    C field  — test / PC / carry control
 *  5..0    UA5..UA0 — next microaddress
 *
 * 指导书里字段位号（15..13 / 12..10 / 9..7）与 9 位直接控制位相加会超过
 * 24 位，因此这里按 9+3+3+3+6 = 24 的布局实现，并在界面中完整展示译码。
 */

export type MicroMode = 'legacy' | 'dvcc'

export const A_FIELD = {
  NONE: 0,
  LDR0: 1,
  LDDR1: 2,
  LDDR2: 3,
  LDIR: 4,
  LOAD: 5,
  LDAR: 6,
} as const

export const A_LABELS: Record<number, string> = {
  0: '—',
  1: 'LDR0',
  2: 'LDDR1',
  3: 'LDDR2',
  4: 'LDIR',
  5: 'LOAD',
  6: 'LDAR',
  7: '—',
}

export const B_FIELD = {
  RAM: 0,
  R0: 1,
  R1: 2,
  R2: 3,
  SHIFT: 4,
  ALU: 5,
  PC: 6,
  SW: 7,
} as const

export const B_LABELS: Record<number, string> = {
  0: 'RAM→BUS',
  1: 'R0→BUS',
  2: 'R1→BUS',
  3: 'R2→BUS',
  4: '299→BUS',
  5: 'ALU→BUS',
  6: 'PC→BUS',
  7: 'SW→BUS',
}

export const C_FIELD = {
  NONE: 0,
  P1: 1,
  P2: 2,
  P3: 3,
  P4: 4,
  AR: 5,
  LDPC: 6,
  LD_PC: 7,
} as const

export const C_LABELS: Record<number, string> = {
  0: '—',
  1: 'P(1) 指令译码',
  2: 'P(2)',
  3: 'P(3)',
  4: 'P(4) 控制台',
  5: 'CY←进位',
  6: 'PC+1',
  7: 'PC←BUS',
}

export const ALU_A_LABELS: Record<number, string> = {
  0: 'DR1',
  1: 'R0',
  2: 'R1',
  3: 'R2',
}

/** 同系列指导书表 6.1。B1/B0 直接选外设，与 3 位 B 字段的内部总线源独立。 */
export const DVCC_IO_LABELS: Record<number, string> = {
  0: 'KD 输入',
  1: 'RAM',
  2: 'LED 输出',
  3: '—',
}

export const DVCC_A_LABELS: Record<number, string> = {
  ...A_LABELS,
  1: 'LDRi',
  5: 'LDAD（PC 置数）',
}

export const DVCC_B_LABELS: Record<number, string> = {
  ...B_LABELS,
  0: '—',
  1: 'RS→BUS',
  2: 'RD→BUS',
  3: 'RI（R2）→BUS',
  7: '—',
}

export const DVCC_C_LABELS: Record<number, string> = {
  ...C_LABELS,
  2: 'P(2) IR3–2',
  3: 'P(3) CY 或 ZI',
  5: 'AR（锁存 CY、ZI）',
  6: 'LDPC',
  7: '—',
}

export const MICRO_ROM_SIZE = 64

/** C8JH 表 6.2，按位号 24→1 排列。原表 0DH 的 STA 未置 WE。 */
export function dvccRom(corrected: boolean): Uint32Array {
  const rom = new Uint32Array(MICRO_ROM_SIZE)
  rom.set([
    0x058110, 0x05ed82, 0x04c048, 0x04e004, 0x04b005, 0x05a206, 0x959a01, 0x04e00d,
    0x041001, 0x05ed83, 0x05ed87, 0x05ed8e, 0x05ed96, 0x048201, 0x04e00f, 0x04a015,
    0x05ed92, 0x05ed94, 0x04a017, 0x058001, 0x042018, 0x070a01, 0x04d181, 0x070a10,
    0x068a11,
  ])
  if (corrected) rom[0x0d] |= 1 << 17
  return rom
}

export interface MicroFields {
  s3: number
  s2: number
  s1: number
  s0: number
  m: number
  cn: number
  we: number
  b1: number
  b0: number
  a: number
  b: number
  c: number
  ua: number
}

export function decodeMicro(word: number): MicroFields {
  const w = word >>> 0
  return {
    s3: (w >>> 23) & 1,
    s2: (w >>> 22) & 1,
    s1: (w >>> 21) & 1,
    s0: (w >>> 20) & 1,
    m: (w >>> 19) & 1,
    cn: (w >>> 18) & 1,
    we: (w >>> 17) & 1,
    b1: (w >>> 16) & 1,
    b0: (w >>> 15) & 1,
    a: (w >>> 12) & 7,
    b: (w >>> 9) & 7,
    c: (w >>> 6) & 7,
    ua: w & 0x3f,
  }
}

export function encodeMicro(fields: Partial<MicroFields>): number {
  const s =
    ((fields.s3 ?? 0) << 3) |
    ((fields.s2 ?? 0) << 2) |
    ((fields.s1 ?? 0) << 1) |
    (fields.s0 ?? 0)
  const direct =
    (s << 5) |
    ((fields.m ?? 0) << 4) |
    ((fields.cn ?? 1) << 3) |
    ((fields.we ?? 0) << 2) |
    ((fields.b1 ?? 0) << 1) |
    (fields.b0 ?? 0)
  return (
    (((direct << 15) |
      (((fields.a ?? 0) & 7) << 12) |
      (((fields.b ?? 7) & 7) << 9) |
      (((fields.c ?? 0) & 7) << 6) |
      ((fields.ua ?? 1) & 0x3f)) >>>
      0)
  )
}

export function microToHex(word: number): string {
  return (word >>> 0).toString(16).toUpperCase().padStart(6, '0')
}

export function aluFunctionName(fields: Pick<MicroFields, 's3' | 's2' | 's1' | 's0' | 'm' | 'cn'>): string {
  const s = (fields.s3 << 3) | (fields.s2 << 2) | (fields.s1 << 1) | fields.s0
  if (fields.m) {
    const names = [
      '~A', '~(A|B)', '~A·B', '0', '~(A·B)', '~B', 'A⊕B', 'A·~B',
      '~A|B', '~(A⊕B)', 'B', 'A·B', '1', 'A|~B', 'A|B', 'A',
    ]
    return `逻辑 ${names[s]}`
  }
  const names = [
    'A', 'A+B', 'A+~B', '−1', 'A+A·~B', '(A|B)+A·~B', 'A−B−1', 'A·~B',
    'A+A·B', 'A+B', '(A|~B)+A·B', 'A·B−1', '2A', '(A|B)+A', '(A|~B)+A', 'A−1',
  ]
  return `算术 ${names[s]}${fields.cn === 0 ? ' + 进位' : ''}`
}

/** P(1) hardware dispatch: IR high nibble → fixed microaddress. */
export const P1_TARGETS: Record<number, number> = {
  0x0: 0x09, // IN
  0x1: 0x03, // ADD
  0x2: 0x0a, // STA
  0x3: 0x0d, // OUT
  0x4: 0x11, // JMP
}
export const P1_FALLBACK = 0x08

/** P(4) console dispatch: {SWC,SWA} → microaddress. */
export function p4Target(swc: number, swa: number): number {
  const code = (swc << 1) | swa
  if (code === 0b00) return 0x18 // 读内存
  if (code === 0b01) return 0x1b // 写内存
  if (code === 0b11) return 0x01 // 运行程序
  return 0x08 // 10: 空操作
}

export function p1Target(ir: number): number {
  return P1_TARGETS[(ir >>> 4) & 0xf] ?? P1_FALLBACK
}

interface MicroSpec {
  s?: number
  m?: 0 | 1
  cn?: 0 | 1
  we?: 0 | 1
  sel?: 0 | 1 | 2 | 3
  a?: number
  b?: number
  c?: number
  ua?: number
}

export function micro(spec: MicroSpec): number {
  const s = spec.s ?? 0
  return encodeMicro({
    s3: (s >>> 3) & 1,
    s2: (s >>> 2) & 1,
    s1: (s >>> 1) & 1,
    s0: s & 1,
    m: spec.m ?? 0,
    cn: spec.cn ?? 1,
    we: spec.we ?? 0,
    b1: ((spec.sel ?? 0) >>> 1) & 1,
    b0: (spec.sel ?? 0) & 1,
    a: spec.a ?? 0,
    b: spec.b ?? 7,
    c: spec.c ?? 0,
    ua: spec.ua ?? 1,
  })
}

export const MICRO_COMMENTS: Record<number, string> = {
  0x00: '控制台命令判别 P(4)：读内存 / 写内存 / 运行程序',
  0x01: '取指 T0：PC→AR，PC+1',
  0x02: '取指 T1：RAM→BUS，BUS→IR，P(1) 按操作码转移',
  0x03: 'ADD：PC→AR，PC+1',
  0x04: 'ADD：RAM→BUS，BUS→AR（取操作数地址）',
  0x05: 'ADD：RAM→BUS，BUS→DR2',
  0x06: 'ADD：R0→BUS，BUS→DR1',
  0x07: 'ADD：(DR1)+(DR2)→R0',
  0x08: '空操作 / 非法操作码',
  0x09: 'IN：输入开关→BUS→R0',
  0x0a: 'STA：PC→AR，PC+1',
  0x0b: 'STA：RAM→BUS，BUS→AR（取目标地址）',
  0x0c: 'STA：R0 经 ALU 直通→BUS→RAM',
  0x0d: 'OUT：PC→AR，PC+1',
  0x0e: 'OUT：RAM→BUS，BUS→AR',
  0x0f: 'OUT：RAM→BUS，BUS→DR1',
  0x10: 'OUT：DR1 经 ALU 直通→输出锁存（数码管）',
  0x11: 'JMP：PC→AR，PC+1',
  0x12: 'JMP：RAM→BUS，BUS→AR',
  0x13: 'JMP：RAM→BUS，BUS→PC',
  0x18: '控制台读内存：PC→AR，PC+1',
  0x19: '控制台读内存：RAM→BUS，BUS→DR1',
  0x1a: '控制台读内存：DR1→LED，回到 18',
  0x1b: '控制台写内存：PC→AR，PC+1',
  0x1c: '控制台写内存：(SW)→BUS，BUS→DR1',
  0x1d: '控制台写内存：DR1→RAM，回到 1B',
}

/**
 * Default control store — a verified reconstruction of 表 3-6's intent.
 * 指导书表 3-6 的若干位存在矛盾（见 ReferenceView 勘误），本表保证
 * 5 条机器指令与 3 条控制台命令都在同一套硬件译码下自洽运行。
 */
export function defaultRom(): Uint32Array {
  const rom = new Uint32Array(MICRO_ROM_SIZE)
  const w = (addr: number, spec: MicroSpec) => {
    rom[addr] = micro(spec)
  }

  w(0x00, { c: 4, b: 7, ua: 0x08 }) // P(4) 控制台
  w(0x01, { a: 6, b: 6, c: 6, ua: 0x02 }) // PC→AR, PC+1
  w(0x02, { a: 4, b: 0, c: 1, ua: 0x08 }) // RAM→IR, P(1)

  w(0x03, { a: 6, b: 6, c: 6, ua: 0x04 }) // ADD
  w(0x04, { a: 6, b: 0, ua: 0x05 })
  w(0x05, { a: 3, b: 0, ua: 0x06 })
  w(0x06, { a: 2, b: 1, ua: 0x07 })
  w(0x07, { s: 9, sel: 0, a: 1, b: 5, ua: 0x01 })

  w(0x08, { a: 0, b: 7, ua: 0x01 }) // NOP
  w(0x09, { a: 1, b: 7, ua: 0x01 }) // IN

  w(0x0a, { a: 6, b: 6, c: 6, ua: 0x0b }) // STA
  w(0x0b, { a: 6, b: 0, ua: 0x0c })
  w(0x0c, { s: 0, sel: 1, we: 1, a: 0, b: 5, ua: 0x01 })

  w(0x0d, { a: 6, b: 6, c: 6, ua: 0x0e }) // OUT
  w(0x0e, { a: 6, b: 0, ua: 0x0f })
  w(0x0f, { a: 2, b: 0, ua: 0x10 })
  w(0x10, { s: 0, sel: 0, a: 5, b: 5, ua: 0x01 })

  w(0x11, { a: 6, b: 6, c: 6, ua: 0x12 }) // JMP
  w(0x12, { a: 6, b: 0, ua: 0x13 })
  w(0x13, { a: 0, b: 0, c: 7, ua: 0x01 })

  w(0x14, { a: 0, b: 7, ua: 0x01 })
  w(0x15, { a: 0, b: 7, ua: 0x01 })
  w(0x16, { a: 0, b: 7, ua: 0x01 })
  w(0x17, { a: 0, b: 7, ua: 0x01 })

  w(0x18, { a: 6, b: 6, c: 6, ua: 0x19 }) // 读内存
  w(0x19, { a: 2, b: 0, ua: 0x1a })
  w(0x1a, { s: 0, sel: 0, a: 5, b: 5, ua: 0x18 })

  w(0x1b, { a: 6, b: 6, c: 6, ua: 0x1c }) // 写内存
  w(0x1c, { a: 2, b: 7, ua: 0x1d })
  w(0x1d, { s: 0, sel: 0, we: 1, a: 0, b: 5, ua: 0x1b })

  return rom
}

/** Monitor program from 实验七: IN; ADD [0A]; STA [0B]; OUT [0B]; JMP 00. */
export const MONITOR_PROGRAM: Record<number, number> = {
  0x00: 0x00, // IN
  0x01: 0x10, // ADD  [0A]
  0x02: 0x0a,
  0x03: 0x20, // STA  [0B]
  0x04: 0x0b,
  0x05: 0x30, // OUT  [0B]
  0x06: 0x0b,
  0x07: 0x40, // JMP  [00]
  0x08: 0x00,
  0x09: 0x00,
  0x0a: 0x05, // 自定义加数
  0x0b: 0x00, // 求和结果
}

/** A harmless NOP-like word used by 实验六 to exercise EEPROM write/read. */
export const SAMPLE_WORD = micro({ a: 0, b: 7, c: 0, ua: 0x2a })
