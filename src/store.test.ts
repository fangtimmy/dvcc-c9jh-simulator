import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test'
import { defaultRom, dvccRom } from './sim/microcode'
import { parseProgram } from './sim/programFile'
import { useApp } from './store'

const state = useApp.getState
const storage = new Map<string, string>()

beforeEach(() => {
  storage.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  useApp.setState({ initialized: false })
  storage.set('dvcc.lab.v1', 'lab7')
})

afterEach(() => vi.unstubAllGlobals())

describe('微程序编程器与模拟板', () => {
  it('restores old ROM arrays and new decoder-aware images after applying lab wiring', () => {
    const old = Array.from(defaultRom())
    old[0] = 0xabcdef
    storage.set('dvcc.rom.v1', JSON.stringify(old))
    state().initApp()
    expect(state().snapshot).toMatchObject({ rom: old, microMode: 'legacy' })
    expect(storage.get('dvcc.rom.v1')).toBe(JSON.stringify(old))
    state().setDecoderMode('dvcc')
    state().writeRomWord(1, 0x058110)
    useApp.setState({ initialized: false })
    state().initApp()
    expect(state().snapshot.microMode).toBe('dvcc')
    expect(state().snapshot.rom.slice(0, 2)).toEqual([0xabcdef, 0x058110])
    state().selectLab('lab7')
    expect(JSON.parse(storage.get('dvcc.rom.v1')!)).toEqual({ mode: 'legacy', rom: Array.from(defaultRom()) })
  })

  it('merges sparse images, keeps KD, and starts the imported ROM at the console dispatch', () => {
    state().initApp()
    state().setKd(3)
    state().startContinuous()
    state().pulse()
    const old = state().snapshot
    state().importProgram(parseProgram('$M00108105\n$P0A01'))
    const { snapshot, autoRunning } = state()
    expect(autoRunning).toBe(false)
    expect(snapshot).toMatchObject({
      microMode: 'dvcc', selMicro: true, progMode: 'run', runControl: 'run', runMode: 'single',
      swc: 1, swa: 1, kd: 3, upc: 0, pc: 0,
    })
    expect(snapshot.rom.slice(1)).toEqual(old.rom.slice(1))
    expect(snapshot.ram.slice(0, 10)).toEqual(old.ram.slice(0, 10))
    expect(snapshot.ram[10]).toBe(1)
    state().pulse()
    expect(state().trace.at(-1)).toMatchObject({ addr: 0, mir: 0x058110, text: '00 · 微指令' })
    state().importProgram(parseProgram('$PFF40'))
    state().importProgram(parseProgram('3F: 123456'))
    expect(state().snapshot.microMode).toBe('dvcc')
    expect(state().snapshot.upc).toBe(0x13)
    expect(state().snapshot.ram[255]).toBe(0x40)
    expect(state().snapshot.rom[63]).toBe(0x123456)
  })

  it('validates both memories before applying any part of a malformed image', () => {
    state().initApp()
    const old = state().snapshot
    expect(() => state().importProgram({ rom: { 0: 1 }, ram: { 5: 2, 256: 1 }, mode: 'dvcc' })).toThrow('越界')
    state().setKd(old.kd)
    expect(state().snapshot.rom).toEqual(old.rom)
    expect(state().snapshot.ram).toEqual(old.ram)
    expect(state().snapshot.microMode).toBe(old.microMode)
  })

  it('only reports OUT when the board strobes the output latch during this run', () => {
    state().initApp()
    state().setKd(3)
    state().importProgram({ rom: dvccRom(true), ram: {}, mode: 'dvcc' })
    state().runUntilOutput()
    expect(state().toast?.tone).toBe('success')
    expect(state().snapshot.outLatch).toBe(8)
    state().importProgram({ rom: { 0: 0 }, ram: {}, mode: 'dvcc' })
    state().runUntilOutput()
    expect(state().toast?.tone).toBe('warn')
    expect(state().toast?.text).toContain('超时')
    state().loadDefaultRom()
    expect(state().snapshot.microMode).toBe('legacy')
    expect(state().snapshot.rom).toEqual(Array.from(defaultRom()))
  })
})
