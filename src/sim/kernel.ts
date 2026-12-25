/**
 * Tiny discrete-event, gate/IC-level logic simulator.
 *
 * Nets are resolved from multiple drivers with strong/weak strengths, so
 * tri-state buses, pull-down packs and bus contention behave like wires.
 * Devices sample resolved net levels and drive output nets after a delay.
 */

export const L0 = 0 as const
export const L1 = 1 as const
export const LZ = 2 as const
export const LX = 3 as const

export type Level = 0 | 1 | 2 | 3

export const STRONG = 0
export const WEAK = 1

export function isHigh(level: Level): boolean {
  return level === L1
}

export function inv(level: Level): Level {
  if (level === L0) return L1
  if (level === L1) return L0
  return level === LZ ? LZ : LX
}

export function andGate(...levels: Level[]): Level {
  let hasUnknown = false
  for (const level of levels) {
    if (level === L0) return L0
    if (level !== L1) hasUnknown = true
  }
  return hasUnknown ? LX : L1
}

export function orGate(...levels: Level[]): Level {
  let hasUnknown = false
  for (const level of levels) {
    if (level === L1) return L1
    if (level !== L0) hasUnknown = true
  }
  return hasUnknown ? LX : L0
}

export function xorGate(a: Level, b: Level): Level {
  if ((a !== L0 && a !== L1) || (b !== L0 && b !== L1)) return LX
  return a === b ? L0 : L1
}

export function nandGate(...levels: Level[]): Level {
  return inv(andGate(...levels))
}

export function norGate(...levels: Level[]): Level {
  return inv(orGate(...levels))
}

export function levelName(level: Level): string {
  return level === L0 ? '0' : level === L1 ? '1' : level === LZ ? 'Z' : 'X'
}

export function bitsToNumber(levels: Level[]): { value: number; unknown: boolean } {
  let value = 0
  let unknown = false
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] === L1) value |= 1 << i
    else if (levels[i] !== L0) unknown = true
  }
  return { value, unknown }
}

export interface WaveEvent {
  t: number
  net: number
  level: Level
}

export interface DeviceDefinition {
  name: string
  ref?: string
  kind: string
  delay?: number
  eval: (sim: Simulator) => void
  /** Pin name → net id, used by the chip inspector. */
  pins?: Record<string, number>
  /** Optional human-readable description for the inspector. */
  note?: string
}

export interface Device extends DeviceDefinition {
  id: number
  delay: number
  inputs: Set<number>
  queued: boolean
}

interface ScheduledEvent {
  t: number
  seq: number
  run: () => void
}

/** Small binary heap keyed on (t, seq). */
class EventHeap {
  private items: ScheduledEvent[] = []
  get size() {
    return this.items.length
  }
  peek(): ScheduledEvent | undefined {
    return this.items[0]
  }
  push(event: ScheduledEvent) {
    const a = this.items
    a.push(event)
    let i = a.length - 1
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (this.less(a[i], a[parent])) {
        ;[a[i], a[parent]] = [a[parent], a[i]]
        i = parent
      } else break
    }
  }
  pop(): ScheduledEvent | undefined {
    const a = this.items
    if (a.length === 0) return undefined
    const top = a[0]
    const last = a.pop()!
    if (a.length > 0) {
      a[0] = last
      let i = 0
      for (;;) {
        const l = i * 2 + 1
        const r = l + 1
        let m = i
        if (l < a.length && this.less(a[l], a[m])) m = l
        if (r < a.length && this.less(a[r], a[m])) m = r
        if (m === i) break
        ;[a[i], a[m]] = [a[m], a[i]]
        i = m
      }
    }
    return top
  }
  private less(a: ScheduledEvent, b: ScheduledEvent) {
    return a.t < b.t || (a.t === b.t && a.seq < b.seq)
  }
}

export class Simulator {
  time = 0
  private seq = 0
  private heap = new EventHeap()
  private netNames: string[] = []
  private netByName = new Map<string, number>()
  private levels: Level[] = []
  private drivers: Map<number, Level>[] = []
  private fanout: Device[][] = []
  private watchList: number[] = []
  private watched = new Set<number>()
  private wave: WaveEvent[] = []
  private waveLimit = 40000
  private waveStart = 0
  private nextDriverKey = 1
  readonly devices: Device[] = []
  private deviceByRef = new Map<string, Device>()

  /** Waveform nanoseconds retained in memory. */
  waveSpan = 0

  addNet(name: string): number {
    const existing = this.netByName.get(name)
    if (existing !== undefined) return existing
    const id = this.netNames.length
    this.netNames.push(name)
    this.netByName.set(name, id)
    this.levels.push(LZ)
    this.drivers.push(new Map())
    this.fanout.push([])
    return id
  }

  net(name: string): number {
    const id = this.netByName.get(name)
    if (id === undefined) throw new Error(`Unknown net: ${name}`)
    return id
  }

  netId(name: string): number {
    return this.net(name)
  }

  netName(id: number): string {
    return this.netNames[id] ?? `#${id}`
  }

  allNetNames(): string[] {
    return this.netNames
  }

  level(net: number | string): Level {
    const id = typeof net === 'string' ? this.net(net) : net
    return this.levels[id] ?? LZ
  }

  levelsOf(nets: number[]): Level[] {
    return nets.map((id) => this.levels[id] ?? LZ)
  }

  addDevice(def: DeviceDefinition): Device {
    const device: Device = {
      ...def,
      id: this.devices.length,
      delay: def.delay ?? 10,
      inputs: new Set(),
      queued: false,
    }
    this.devices.push(device)
    if (device.ref) this.deviceByRef.set(device.ref, device)
    return device
  }

  device(ref: string): Device {
    const d = this.deviceByRef.get(ref)
    if (!d) throw new Error(`Unknown device: ${ref}`)
    return d
  }

  /** Declare which nets a device listens to. */
  listen(device: Device, nets: Array<number | string>) {
    for (const n of nets) {
      const id = typeof n === 'string' ? this.net(n) : n
      if (device.inputs.has(id)) continue
      device.inputs.add(id)
      this.fanout[id].push(device)
    }
  }

  /** Declare pins (for inspection) and optionally subscribe to them as inputs. */
  pins(device: Device, pins: Record<string, number>, inputs: string[] = []) {
    device.pins = pins
    this.listen(
      device,
      inputs.map((name) => pins[name]),
    )
  }

  /** Reserve a unique driver key (used for switch banks, pull packs, etc.). */
  driverKey(): number {
    return this.nextDriverKey++
  }

  /** Reserve a contiguous block of driver keys. */
  driverBlock(count: number): number {
    const first = this.nextDriverKey
    this.nextDriverKey += Math.max(1, count)
    return first
  }

  /** Schedule every device once (power-on evaluation). */
  evalAll(delay = 0) {
    for (const device of this.devices) {
      this.at(this.time + Math.max(0, delay), () => device.eval(this))
    }
  }

  /** Drive a net with a numeric driver key. */
  drive(net: number | string, driverKey: number, level: Level, strength: 0 | 1 = STRONG) {
    const id = typeof net === 'string' ? this.net(net) : net
    const map = this.drivers[id]
    const key = driverKey * 2 + strength
    if (map.get(key) === level) return
    map.set(key, level)
    const resolved = this.resolve(map)
    if (resolved !== this.levels[id]) {
      this.levels[id] = resolved
      this.onChange(id, resolved)
    }
  }

  private resolve(map: Map<number, Level>): Level {
    let s0 = false
    let s1 = false
    let w0 = false
    let w1 = false
    for (const [key, level] of map) {
      if (level === LZ) continue
      const weak = (key & 1) === 1
      if (level === L0) {
        if (weak) w0 = true
        else s0 = true
      } else if (level === L1) {
        if (weak) w1 = true
        else s1 = true
      } else {
        // An X from a strong driver poisons the net unless a strong
        // driver stack is already conflicting anyway.
        if (weak) {
          w0 = true
          w1 = true
        } else {
          s0 = true
          s1 = true
        }
      }
    }
    if (s0 && s1) return LX
    if (s0) return L0
    if (s1) return L1
    if (w0 && w1) return LX
    if (w0) return L0
    if (w1) return L1
    return LZ
  }

  private onChange(net: number, level: Level) {
    if (this.watched.has(net)) {
      const event = { t: this.time, net, level }
      if (this.wave.length < this.waveLimit) this.wave.push(event)
      else {
        this.wave[this.waveStart] = event
        this.waveStart = (this.waveStart + 1) % this.waveLimit
      }
    }
    for (const device of this.fanout[net]) {
      if (!device.queued) {
        device.queued = true
        this.heap.push({
          t: this.time + Math.max(1, device.delay),
          seq: this.seq++,
          run: () => {
            device.queued = false
            device.eval(this)
          },
        })
      }
    }
  }

  watch(nets: Array<number | string>) {
    for (const n of nets) {
      const id = typeof n === 'string' ? this.net(n) : n
      if (!this.watched.has(id)) {
        this.watched.add(id)
        this.watchList.push(id)
      }
    }
  }

  watchedIds(): number[] {
    return [...this.watchList]
  }

  waveEvents(): WaveEvent[] {
    if (this.waveStart === 0) return this.wave
    return [...this.wave.slice(this.waveStart), ...this.wave.slice(0, this.waveStart)]
  }

  at(t: number, run: () => void) {
    this.heap.push({ t: Math.max(t, this.time), seq: this.seq++, run })
  }

  after(delta: number, run: () => void) {
    this.at(this.time + delta, run)
  }

  runUntil(t: number) {
    while (this.heap.size > 0 && this.heap.peek()!.t <= t) {
      const event = this.heap.pop()!
      this.time = Math.max(this.time, event.t)
      event.run()
    }
    if (t > this.time) this.time = t
  }

  /** Run queued activity for `delta` nanoseconds. */
  settle(delta = 200) {
    this.runUntil(this.time + delta)
  }

  /** Force a device to re-evaluate shortly (used after poking memory). */
  touch(device: Device, delay = 1) {
    this.at(this.time + delay, () => device.eval(this))
  }

  pinStates(device: Device): Array<{ name: string; level: Level }> {
    if (!device.pins) return []
    return Object.entries(device.pins).map(([name, net]) => ({
      name,
      level: this.levels[net] ?? LZ,
    }))
  }
}
