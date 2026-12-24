import type { BoardSnapshot, MainSwitch, ProgMode } from '../sim/board'
import { useApp } from '../store'

export type Rect = [number, number, number, number]
export type Point = [number, number]
export interface PanelSwitch {
  id: string
  rect: Rect
}

export interface PanelLed {
  id: string
  center: Point
  radius: number
  color: 'red' | 'green'
}

export interface PanelMap {
  image: { width: number; height: number }
  switches: PanelSwitch[]
  leds: PanelLed[]
  digits: Record<'hi' | 'lo', { rect: Rect; segments: Point[][] }>
}

export function hex(value: number, length = 2) {
  return value.toString(16).toUpperCase().padStart(length, '0')
}

const controlLabels: Record<string, string> = {
  'run:control': '运行控制',
  'run:mode': '运行方式',
  'pulse:manual': '手动脉冲',
  'pulse:start': '启动运行',
  'prog:select': '编程',
  'reset:button': '面板复位',
  reset: '总清',
  ja4: 'JA4 移位输出',
  ja6: 'JA6 控制源',
}

export function signalName(id: string) {
  const [kind, key] = id.split(':')
  if (kind === 'main' || kind === 'mainled') return key
  if (kind === 'lddrled') return 'LDDR' + key
  if (kind === 'lzdh') return 'LZD' + (Number(key) + 8)
  if (kind === 'mk' || kind === 'lmd') return kind.toUpperCase() + (Number(key) + 1)
  return controlLabels[id] ?? id.replace(':', '').toUpperCase()
}

export function switchValue(id: string, snap: BoardSnapshot) {
  const [kind, key] = id.split(':')
  switch (kind) {
    case 'kd': case 'ua': case 'mk': return (snap[kind] >>> Number(key)) & 1
    case 'main': return snap.main[key as MainSwitch]
    case 'lddr': return key === '3' ? snap.lddr3 : snap.lddr4
    case 'swc': case 'swa': return snap[kind]
    case 'prog': return snap.progMode
    case 'ja6': return Number(snap.selMicro)
    case 'ja4': return Number(snap.ja4)
    case 'j27': case 'j28': return Number(snap.carryHigh)
    case 'run': return Number(key === 'mode' ? snap.runMode === 'continuous' : snap.runControl === 'run')
    default: return 0
  }
}

const programModes: ProgMode[] = ['run', 'read', 'write']
export const modeNames = { run: '运行', read: '读', write: '写' }

export function switchLabel(id: string, value: number | ProgMode) {
  const label = signalName(id)
  if (id.startsWith('pulse') || id.startsWith('reset')) return label
  if (typeof value === 'string') return label + ' · ' + modeNames[value]
  if (id === 'run:mode') return label + (value ? ' · 连续' : ' · 单步')
  if (id === 'run:control') return label + (value ? ' · 运行' : ' · 停止')
  if (id === 'ja6') return label + (value ? ' · 微控' : ' · 手动')
  if (id === 'j27' || id === 'j28') return label + (value ? ' · 16 位进位' : ' · 8 位进位')
  return label + ' = ' + value
}

export function actuate(id: string) {
  const state = useApp.getState()
  const snap = state.snapshot
  const [kind, key] = id.split(':')
  const mask = 1 << Number(key)
  switch (kind) {
    case 'kd': return state.setKd(snap.kd ^ mask)
    case 'ua': return state.setUa(snap.ua ^ mask)
    case 'mk': return state.setMk(snap.mk ^ mask)
    case 'main': return state.toggleMainSwitch(key as MainSwitch)
    case 'lddr': return key === '3' ? state.setLddr3(!snap.lddr3) : state.setLddr4(!snap.lddr4)
    case 'swc': return state.setSwc(!snap.swc)
    case 'swa': return state.setSwa(!snap.swa)
    case 'ja4': return state.setJa4(!snap.ja4)
    case 'ja6': return state.setMicroMode(!snap.selMicro)
    case 'j27': case 'j28': return state.setCarryHigh(!snap.carryHigh)
    case 'prog': return state.setProgMode(programModes[(programModes.indexOf(snap.progMode) + 1) % 3])
    case 'run':
      if (key === 'mode') return state.setRunMode(snap.runMode === 'continuous' ? 'single' : 'continuous')
      return state.setRunControl(snap.runControl === 'run' ? 'stop' : 'run')
    case 'reset': return state.resetSystem()
    case 'pulse':
      if (key === 'start' && snap.selMicro && snap.runMode === 'continuous' && snap.progMode === 'run' && snap.runControl === 'run') {
        return state.toggleContinuous()
      }
      return state.pulse()
  }
}

export function ledLevel(id: string, snap: BoardSnapshot) {
  const [kind, key] = id.split(':')
  const bit = Number(key)
  switch (kind) {
    case 'lzd': case 'lzdh': {
      const bus = kind === 'lzd' ? snap.busLow : snap.busHigh
      return bus.levels?.[bit] ?? ((bus.value >>> bit) & 1)
    }
    case 'ld': return (snap.kd >>> bit) & 1
    case 'lua': return (snap.upc >>> bit) & 1
    case 'lk': return (snap.ua >>> bit) & 1
    case 'lmd': return (snap.mir >>> bit) & 1
    case 'lad': return (snap.ar >>> bit) & 1
    case 'cy': case 'zi': return snap[kind]
    case 'lswc': return snap.swc
    case 'lswa': return snap.swa
    case 'lddrled': return key === '3' ? snap.lddr3 : snap.lddr4
    case 'mainled': return snap.main[key as MainSwitch]
    default: return 0
  }
}
