import {
  type Device,
  type Level,
  L0,
  L1,
  LZ,
  LX,
  Simulator,
  andGate,
  orGate,
  xorGate,
  inv,
  nandGate,
  norGate,
} from './kernel'

function pinMap(entries: Array<[string, number]>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [name, net] of entries) out[name] = net
  return out
}

/* ------------------------------------------------------------------ */
/* 74LS273 — octal D-type positive-edge-triggered flip-flop           */
/* ------------------------------------------------------------------ */

export interface OctalLatchOptions {
  ref: string
  kind?: string
  d: number[]
  q: number[]
  clk: number
  clrN: number
  note?: string
  delay?: number
}

export function create74LS273(sim: Simulator, opts: OctalLatchOptions): Device {
  const { ref, d, q, clk, clrN } = opts
  const keys = sim.driverBlock(8)
  const state: Level[] = new Array(8).fill(L0)
  let prevClk: Level = L0
  const pins = pinMap([
    ...d.map((n, i) => [`D${i}`, n] as [string, number]),
    ['CLK', clk],
    ['/CLR', clrN],
    ...q.map((n, i) => [`Q${i}`, n] as [string, number]),
  ])
  const device = sim.addDevice({
    name: `${ref} 74LS273`,
    ref,
    kind: opts.kind ?? '74LS273',
    delay: opts.delay ?? 10,
    note: opts.note ?? '八 D 触发器（上升沿锁存，/CLR 异步清零）',
    eval: (s) => {
      const clear = s.level(clrN)
      const c = s.level(clk)
      if (clear === L0) {
        state.fill(L0)
      } else if (prevClk === L0 && c === L1) {
        for (let i = 0; i < 8; i++) state[i] = s.level(d[i])
      }
      prevClk = c
      for (let i = 0; i < 8; i++) s.drive(q[i], keys + i, state[i])
    },
  })
  sim.pins(device, pins, [...d.map((_, i) => `D${i}`), 'CLK', '/CLR'])
  return device
}

/** 74LS374 stores D on CLK↑ independently of its active-low bus enable. */
export function create74LS374(
  sim: Simulator,
  opts: {
    ref: string
    d: number[]
    q: number[]
    clk: number
    oeN: number
    stored: number[]
    resetN: number
    note?: string
  },
): Device {
  const { ref, d, q, clk, oeN, stored, resetN } = opts
  const key = sim.driverBlock(8)
  let prevClk: Level = L0
  const pins = pinMap([
    ...d.map((n, i) => [`D${i}`, n] as [string, number]),
    ['CLK', clk],
    ['/OE', oeN],
    ...q.map((n, i) => [`Q${i}`, n] as [string, number]),
  ])
  const device = sim.addDevice({
    name: `${ref} 74LS374`,
    ref,
    kind: '74LS374',
    delay: 10,
    note: opts.note,
    eval: (s) => {
      const clock = s.level(clk)
      const clear = s.level(resetN) === L0
      if (clear || (prevClk === L0 && clock === L1)) {
        for (let i = 0; i < 8; i++) s.drive(stored[i], key + i, clear ? L0 : s.level(d[i]))
      }
      prevClk = clock
      const oe = s.level(oeN)
      for (let i = 0; i < 8; i++) {
        const output = oe === L1 ? LZ : oe === L0 ? s.level(stored[i]) : LX
        s.drive(q[i], key + i, output)
      }
    },
  })
  sim.pins(device, pins, ['CLK', '/OE'])
  // Board.reset initializes the simulation, including the hidden storage taps.
  // A physical 374 only exposes D, CLK, /OE and the tri-state outputs.
  sim.listen(device, [resetN])
  return device
}

/* ------------------------------------------------------------------ */
/* 74LS74 — dual D flip-flop (one unit)                                */
/* ------------------------------------------------------------------ */

export function create74LS74(
  sim: Simulator,
  opts: { ref: string; d: number; q: number; qn?: number; clk: number; clrN: number; preN?: number; note?: string },
): Device {
  const { ref, d, q, qn, clk, clrN, preN } = opts
  const key = sim.driverBlock(2)
  let state: Level = L0
  let prevClk: Level = L0
  const entries: Array<[string, number]> = [
    ['D', d],
    ['CLK', clk],
    ['/CLR', clrN],
    ['Q', q],
  ]
  if (qn !== undefined) entries.push(['/Q', qn])
  if (preN !== undefined) entries.push(['/PRE', preN])
  const device = sim.addDevice({
    name: `${ref} 74LS74`,
    ref,
    kind: '74LS74',
    delay: 10,
    note: opts.note ?? '正沿 D 触发器，/CLR、/PRE 异步置位',
    eval: (s) => {
      const clear = s.level(clrN)
      const preset = preN === undefined ? L1 : s.level(preN)
      const c = s.level(clk)
      if (clear === L0) state = L0
      else if (preset === L0) state = L1
      else if (prevClk === L0 && c === L1) state = s.level(d)
      prevClk = c
      s.drive(q, key, state)
      if (qn !== undefined) s.drive(qn, key + 1, inv(state))
    },
  })
  sim.pins(
    device,
    pinMap(entries),
    ['D', 'CLK', '/CLR', ...(preN !== undefined ? ['/PRE'] : [])],
  )
  return device
}

/* ------------------------------------------------------------------ */
/* 74LS245 — octal bus transceiver                                     */
/* ------------------------------------------------------------------ */

export function create74LS245(
  sim: Simulator,
  opts: { ref: string; a: number[]; b: number[]; dir: number; oeN: number; note?: string },
): Device {
  const { ref, a, b, dir, oeN } = opts
  const keys = sim.driverBlock(16)
  const pins = pinMap([
    ...a.map((n, i) => [`A${i}`, n] as [string, number]),
    ...b.map((n, i) => [`B${i}`, n] as [string, number]),
    ['DIR', dir],
    ['/OE', oeN],
  ])
  const device = sim.addDevice({
    name: `${ref} 74LS245`,
    ref,
    kind: '74LS245',
    delay: 12,
    note: opts.note ?? '八路三态总线收发器；DIR=H 时 A→B，/OE=L 使能',
    eval: (s) => {
      const oe = s.level(oeN)
      const direction = s.level(dir)
      if (oe !== L0) {
        for (let i = 0; i < 8; i++) {
          s.drive(a[i], keys + i, LZ)
          s.drive(b[i], keys + 8 + i, LZ)
        }
        return
      }
      if (direction === L1) {
        const levels = a.map((n) => s.level(n))
        for (let i = 0; i < 8; i++) {
          s.drive(a[i], keys + i, LZ)
          s.drive(b[i], keys + 8 + i, levels[i])
        }
      } else if (direction === L0) {
        const levels = b.map((n) => s.level(n))
        for (let i = 0; i < 8; i++) {
          s.drive(b[i], keys + 8 + i, LZ)
          s.drive(a[i], keys + i, levels[i])
        }
      } else {
        for (let i = 0; i < 8; i++) {
          s.drive(a[i], keys + i, LX)
          s.drive(b[i], keys + 8 + i, LX)
        }
      }
    },
  })
  sim.pins(device, pins, [...a.map((_, i) => `A${i}`), ...b.map((_, i) => `B${i}`), 'DIR', '/OE'])
  return device
}

/* ------------------------------------------------------------------ */
/* 74LS181 — 4-bit ALU, bit-level function-select + ripple-carry adder */
/* ------------------------------------------------------------------ */

function logicBit(fn: number, a: Level, b: Level): Level {
  switch (fn) {
    case 0: return inv(a)
    case 1: return norGate(a, b)
    case 2: return andGate(inv(a), b)
    case 3: return L0
    case 4: return nandGate(a, b)
    case 5: return inv(b)
    case 6: return xorGate(a, b)
    case 7: return andGate(a, inv(b))
    case 8: return orGate(inv(a), b)
    case 9: return inv(xorGate(a, b))
    case 10: return b
    case 11: return andGate(a, b)
    case 12: return L1
    case 13: return orGate(a, inv(b))
    case 14: return orGate(a, b)
    default: return a
  }
}

/**
 * Arithmetic functions are decomposed into two per-bit operands X and Y plus
 * the carry input, then fed through a real ripple-carry chain of XOR/AND/OR
 * gates. This reproduces the 74LS181 positive-logic table and CN4 carry.
 */
function arithmeticOperands(fn: number, a: Level, b: Level): [Level, Level] {
  const nb = inv(b)
  const ab = andGate(a, b)
  switch (fn) {
    case 0: return [a, L0]
    case 1: return [a, b]
    case 2: return [a, nb]
    case 3: return [L1, L0]
    case 4: return [a, andGate(a, nb)]
    case 5: return [orGate(a, b), andGate(a, nb)]
    case 6: return [a, nb]
    case 7: return [andGate(a, nb), L0]
    case 8: return [a, ab]
    case 9: return [a, b]
    case 10: return [orGate(a, nb), ab]
    case 11: return [ab, L1]
    case 12: return [a, a]
    case 13: return [orGate(a, b), a]
    case 14: return [orGate(a, nb), a]
    default: return [a, L1]
  }
}

export function create74LS181(
  sim: Simulator,
  opts: {
    ref: string
    a: number[]
    b: number[]
    s: number[]
    m: number
    cn: number
    f: number[]
    cn4: number
    note?: string
  },
): Device {
  const { ref, a, b, s, m, cn, f, cn4 } = opts
  const keys = sim.driverBlock(5)
  const pins = pinMap([
    ...a.map((n, i) => [`A${i}`, n] as [string, number]),
    ...b.map((n, i) => [`B${i}`, n] as [string, number]),
    ...s.map((n, i) => [`S${i}`, n] as [string, number]),
    ['M', m],
    ['CN', cn],
    ...f.map((n, i) => [`F${i}`, n] as [string, number]),
    ['CN4', cn4],
  ])
  const inputs: string[] = [
    ...a.map((_, i) => `A${i}`),
    ...b.map((_, i) => `B${i}`),
    ...s.map((_, i) => `S${i}`),
    'M',
    'CN',
  ]
  const device = sim.addDevice({
    name: `${ref} 74LS181`,
    ref,
    kind: '74LS181',
    delay: opts.note ? 18 : 16,
    note: opts.note ?? '4 位算术逻辑单元（位片级组合逻辑 + 行波进位链，正逻辑表）',
    eval: (sim) => {
      const sLevels = s.map((n) => sim.level(n))
      const knownS = sLevels.every((l) => l === L0 || l === L1)
      const fn = knownS ? (sLevels[0] ? 1 : 0) | (sLevels[1] ? 2 : 0) | (sLevels[2] ? 4 : 0) | (sLevels[3] ? 8 : 0) : -1
      const mode = sim.level(m)
      const aLevels = a.map((n) => sim.level(n))
      const bLevels = b.map((n) => sim.level(n))

      if (fn < 0) {
        for (let i = 0; i < 4; i++) sim.drive(f[i], keys + i, LX)
        sim.drive(cn4, keys + 4, LX)
        return
      }

      if (mode === L1) {
        for (let i = 0; i < 4; i++) sim.drive(f[i], keys + i, logicBit(fn, aLevels[i], bLevels[i]))
        sim.drive(cn4, keys + 4, L1)
        return
      }
      if (mode !== L0) {
        for (let i = 0; i < 4; i++) sim.drive(f[i], keys + i, LX)
        sim.drive(cn4, keys + 4, LX)
        return
      }

      // Positive-logic table: CN pin high = no carry, low = carry-in.
      let carry: Level = inv(sim.level(cn))
      const outputs: Level[] = []
      for (let i = 0; i < 4; i++) {
        const [x, y] = arithmeticOperands(fn, aLevels[i], bLevels[i])
        const p = xorGate(x, y)
        const sum = xorGate(p, carry)
        const g = andGate(x, y)
        carry = orGate(g, andGate(p, carry))
        outputs.push(sum)
      }
      for (let i = 0; i < 4; i++) sim.drive(f[i], keys + i, outputs[i])
      sim.drive(cn4, keys + 4, inv(carry))
    },
  })
  sim.pins(device, pins, inputs)
  return device
}

/* ------------------------------------------------------------------ */
/* 74LS299 — 8-bit universal shift/storage register                    */
/* ------------------------------------------------------------------ */

/**
 * Core truth table used here (S1,S0):
 *   00 hold · 01 shift toward Q7 (DS0 enters Q0) · 10 shift toward Q0
 *   (DS7 enters Q7) · 11 parallel load D0..D7.
 * 实验箱在 299 前面用门电路把 S0/S1/M 与循环反馈组合成上述模式。
 */
export function create74LS299(
  sim: Simulator,
  opts: {
    ref: string
    d: number[]
    q: number[]
    s0: number
    s1: number
    ds0: number
    ds7: number
    clk: number
    clrN: number
  },
): Device {
  const { ref, d, q, s0, s1, ds0, ds7, clk, clrN } = opts
  const keys = sim.driverBlock(8)
  const state: Level[] = new Array(8).fill(L0)
  let prevClk: Level = L0
  const pins = pinMap([
    ...d.map((n, i) => [`D${i}`, n] as [string, number]),
    ...q.map((n, i) => [`Q${i}`, n] as [string, number]),
    ['S0', s0],
    ['S1', s1],
    ['DS0', ds0],
    ['DS7', ds7],
    ['CLK', clk],
    ['/CLR', clrN],
  ])
  const device = sim.addDevice({
    name: `${ref} 74LS299`,
    ref,
    kind: '74LS299',
    delay: 12,
    note: '8 位通用移位/存储寄存器（8×D 触发器 + 4 选 1 模式选择）',
    eval: (s) => {
      const clear = s.level(clrN)
      const c = s.level(clk)
      if (clear === L0) {
        state.fill(L0)
      } else if (prevClk === L0 && c === L1) {
        const mode = (s.level(s1) === L1 ? 2 : 0) | (s.level(s0) === L1 ? 1 : 0)
        const dLevels = d.map((n) => s.level(n))
        if (mode === 0) {
          // hold
        } else if (mode === 1) {
          for (let i = 7; i >= 1; i--) state[i] = state[i - 1]
          state[0] = s.level(ds0)
        } else if (mode === 2) {
          for (let i = 0; i < 7; i++) state[i] = state[i + 1]
          state[7] = s.level(ds7)
        } else {
          for (let i = 0; i < 8; i++) state[i] = dLevels[i]
        }
      }
      prevClk = c
      for (let i = 0; i < 8; i++) s.drive(q[i], keys + i, state[i])
    },
  })
  sim.pins(
    device,
    pins,
    [...d.map((_, i) => `D${i}`), 'S0', 'S1', 'DS0', 'DS7', 'CLK', '/CLR'],
  )
  return device
}

/* ------------------------------------------------------------------ */
/* 74LS161 — 4-bit synchronous presettable binary counter             */
/* ------------------------------------------------------------------ */

export function create74LS161(
  sim: Simulator,
  opts: {
    ref: string
    clk: number
    clrN: number
    loadN: number
    enp: number
    ent: number
    d: number[]
    q: number[]
    rco: number
    note?: string
  },
): Device {
  const { ref, clk, clrN, loadN, enp, ent, d, q, rco } = opts
  const keys = sim.driverBlock(5)
  let state: Level[] = [L0, L0, L0, L0]
  let prevClk: Level = L0
  const pins = pinMap([
    ['CLK', clk],
    ['/CLR', clrN],
    ['/LD', loadN],
    ['ENP', enp],
    ['ENT', ent],
    ...d.map((n, i) => [`D${i}`, n] as [string, number]),
    ...q.map((n, i) => [`Q${i}`, n] as [string, number]),
    ['RCO', rco],
  ])
  const device = sim.addDevice({
    name: `${ref} 74LS161`,
    ref,
    kind: '74LS161',
    delay: 14,
    note: opts.note ?? '4 位同步二进制计数器（异步清零/置数，同步计数）',
    eval: (s) => {
      const clear = s.level(clrN)
      const c = s.level(clk)
      if (clear === L0) {
        state = [L0, L0, L0, L0]
      } else if (prevClk === L0 && c === L1) {
        if (s.level(loadN) === L0) {
          state = d.map((n) => s.level(n))
        } else if (s.level(enp) === L1 && s.level(ent) === L1) {
          if (state.every((l) => l === L0 || l === L1)) {
            const value = (state[0] ? 1 : 0) | (state[1] ? 2 : 0) | (state[2] ? 4 : 0) | (state[3] ? 8 : 0)
            const next = (value + 1) & 15
            state = [next & 1 ? L1 : L0, next & 2 ? L1 : L0, next & 4 ? L1 : L0, next & 8 ? L1 : L0]
          }
        }
      }
      prevClk = c
      for (let i = 0; i < 4; i++) s.drive(q[i], keys + i, state[i])
      const allOnes = state.every((l) => l === L1)
      s.drive(rco, keys + 4, allOnes && s.level(ent) === L1 ? L1 : L0)
    },
  })
  sim.pins(device, pins, ['CLK', '/CLR', '/LD', 'ENP', 'ENT', 'D0', 'D1', 'D2', 'D3'])
  return device
}

/* ------------------------------------------------------------------ */
/* 6264 — 8K×8 SRAM (only A0..A7 decoded by board → 256 bytes used)   */
/* ------------------------------------------------------------------ */

export interface SramHandle {
  device: Device
  mem: Uint8Array
  peek(addr: number): number
  poke(addr: number, value: number): void
  dump(): number[]
}

export function createSRAM6264(
  sim: Simulator,
  opts: { ref: string; a: number[]; d: number[]; csN: number; oeN: number; weN: number; note?: string },
): SramHandle {
  const { ref, a, d, csN, oeN, weN } = opts
  const keys = sim.driverBlock(8)
  const mem = new Uint8Array(256)
  let prevWe: Level = L1
  let prevCs: Level = L1
  const pins = pinMap([
    ...a.map((n, i) => [`A${i}`, n] as [string, number]),
    ...d.map((n, i) => [`D${i}`, n] as [string, number]),
    ['/CS1', csN],
    ['/OE', oeN],
    ['/WE', weN],
  ])

  function addrFromNets(s: Simulator): number {
    let addr = 0
    for (let i = 0; i < a.length; i++) {
      if (s.level(a[i]) === L1) addr |= 1 << i
    }
    return addr & 0xff
  }

  const device = sim.addDevice({
    name: `${ref} 6264`,
    ref,
    kind: '6264',
    delay: 15,
    note: opts.note ?? '8K×8 静态 RAM；本机仅 A0–A7 接入 → 256 字节，片内按位存储',
    eval: (s) => {
      const cs = s.level(csN)
      const oe = s.level(oeN)
      const we = s.level(weN)
      const addr = addrFromNets(s)

      // Write on rising edge of /WE while /CS is low (or /CS rising while /WE low).
      const weRise = prevWe === L0 && we === L1 && cs === L0
      const csRise = prevCs === L0 && cs === L1 && we === L0
      if (weRise || csRise) {
        const writeAddr = addrFromNets(s)
        let value = 0
        for (let i = 0; i < 8; i++) if (s.level(d[i]) === L1) value |= 1 << i
        mem[writeAddr] = value
      }
      prevWe = we
      prevCs = cs

      if (cs === L0 && oe === L0 && we === L1) {
        const value = mem[addr]
        for (let i = 0; i < 8; i++) s.drive(d[i], keys + i, value & (1 << i) ? L1 : L0)
      } else {
        for (let i = 0; i < 8; i++) s.drive(d[i], keys + i, LZ)
      }
    },
  })
  sim.pins(device, pins, [...a.map((_, i) => `A${i}`), '/CS1', '/OE', '/WE'])

  return {
    device,
    mem,
    peek: (addr) => mem[addr & 0xff],
    poke: (addr, value) => {
      mem[addr & 0xff] = value & 0xff
      sim.touch(device, 1)
    },
    dump: () => Array.from(mem),
  }
}

/* ------------------------------------------------------------------ */
/* 28C16 EEPROM — 64×8 slice used for the 24-bit control store        */
/* ------------------------------------------------------------------ */

export interface EepromHandle {
  device: Device
  mem: Uint8Array
  poke(addr: number, value: number): void
}

export function create28C16(
  sim: Simulator,
  opts: { ref: string; a: number[]; d: number[]; oeN: number; note?: string },
): EepromHandle {
  const { ref, a, d, oeN } = opts
  const keys = sim.driverBlock(8)
  const mem = new Uint8Array(64)
  const pins = pinMap([
    ...a.map((n, i) => [`A${i}`, n] as [string, number]),
    ...d.map((n, i) => [`D${i}`, n] as [string, number]),
    ['/OE', oeN],
  ])
  const device = sim.addDevice({
    name: `${ref} 28C16`,
    ref,
    kind: '28C16',
    delay: 18,
    note: opts.note ?? '2K×8 EEPROM（实验中仅使用 A0–A5，64 个微地址单元，一片负责 8 位）',
    eval: (s) => {
      const oe = s.level(oeN)
      if (oe !== L0) {
        for (let i = 0; i < 8; i++) s.drive(d[i], keys + i, LZ)
        return
      }
      let addr = 0
      for (let i = 0; i < a.length; i++) if (s.level(a[i]) === L1) addr |= 1 << i
      const value = mem[addr & 63]
      for (let i = 0; i < 8; i++) s.drive(d[i], keys + i, value & (1 << i) ? L1 : L0)
    },
  })
  sim.pins(device, pins, [...a.map((_, i) => `A${i}`), '/OE'])
  return {
    device,
    mem,
    poke: (addr, value) => {
      mem[addr & 63] = value & 0xff
      sim.touch(device, 1)
    },
  }
}

/* ------------------------------------------------------------------ */
/* 3-to-8 decoder / GAL field decoder                                  */
/* ------------------------------------------------------------------ */

export function createDecoder(
  sim: Simulator,
  opts: { ref: string; kind?: string; inputs: number[]; outputs: number[]; note?: string },
): Device {
  const { ref, inputs, outputs } = opts
  const keys = sim.driverBlock(8)
  const pins = pinMap([
    ...inputs.map((n, i) => [`IN${i}`, n] as [string, number]),
    ...outputs.map((n, i) => [`Y${i}`, n] as [string, number]),
  ])
  const device = sim.addDevice({
    name: `${ref} ${opts.kind ?? 'GAL16V8'}`,
    ref,
    kind: opts.kind ?? 'GAL16V8',
    delay: 14,
    note: opts.note ?? '3 线—8 线译码器（与门阵列实现）',
    eval: (s) => {
      const levels = inputs.map((n) => s.level(n))
      if (!levels.every((l) => l === L0 || l === L1)) {
        for (let i = 0; i < 8; i++) s.drive(outputs[i], keys + i, LX)
        return
      }
      let value = 0
      for (let i = 0; i < levels.length; i++) if (levels[i] === L1) value |= 1 << i
      for (let i = 0; i < 8; i++) s.drive(outputs[i], keys + i, value === i ? L1 : L0)
    },
  })
  sim.pins(device, pins, inputs.map((_, i) => `IN${i}`))
  return device
}

export { andGate, orGate, xorGate, inv, nandGate, norGate }
