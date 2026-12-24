import { useRef, useState, type ChangeEvent } from 'react'
import { board, useApp } from '../store'
import {
  A_LABELS, ALU_A_LABELS, B_LABELS, C_LABELS, decodeMicro, dvccRom, microToHex,
  DVCC_A_LABELS, DVCC_B_LABELS, DVCC_C_LABELS, DVCC_IO_LABELS, type MicroMode,
} from '../sim/microcode'
import { parseProgram, serializeProgram, type ProgramFormat } from '../sim/programFile'
import { hex } from './panel'

const sweeps = [80, 120, 240, 480, 960]
const channels = {
  时序: ['T1', 'T2', 'T3', 'T4', 'CLK_DR1', 'CLK_DR2', 'CLK_MIR', 'CLK_UPC'],
  控制: ['CLK_LDAR', 'CLK_LOAD', 'CLK_CY', 'WR_PULSE', 'RAM_WE_N', 'E_ALUB_OE_N', 'E_SWB_OE_N', 'E_SR_OE_N'],
  总线: ['BUS7', 'BUS6', 'BUS5', 'BUS4', 'BUS3', 'BUS2', 'BUS1', 'BUS0'],
}
type Channel = keyof typeof channels
type Probe = Channel | '芯片' | '记录' | '内存'
const probes: Probe[] = ['时序', '控制', '总线', '芯片', '记录', '内存']

function Waveform({ channel, sweep }: { channel: Channel; sweep: number }) {
  const wave = board.waveSnapshot()
  const start = Math.max(wave.now - 10 * sweep, 0)
  const supplyX = (time: number) => 126 + (time - start) * 64 / sweep
  const supplyY = (level: number) => level === 1 ? 9 : level === 0 ? 39 : 24
  return (
    <svg className="sk-waves" viewBox="0 0 790 455" role="img" aria-label={channel + '信号波形'}>
      <defs>
        <pattern id="sk-graticule" x="126" y="24" width="64" height="50" patternUnits="userSpaceOnUse">
          <path d="M 0 0 V 50 H 64" fill="none" stroke="#83bc8499" strokeWidth="1" />
          <path d="M 32 0 V 50 M 0 25 H 64" fill="none" stroke="#85b58a65" strokeDasharray="2 5" />
        </pattern>
      </defs>
      <rect x="126" y="24" width="640" height="400" fill="url(#sk-graticule)" stroke="#83bc8455" />
      <text x="126" y="17">{sweep} ns / div</text>
      <text x="764" y="17" textAnchor="end">t = {wave.now.toLocaleString('en-US')} ns</text>
      {channels[channel].map((name, index) => {
        const net = wave.watched.find(signal => signal.name === name)?.net
        const edges = []
        let level: number = board.netLevel(name)
        for (let eventIndex = wave.events.length - 1; eventIndex >= 0; eventIndex--) {
          const event = wave.events[eventIndex]
          if (event.net !== net) continue
          if (event.t < start) { level = event.level; break }
          edges.push(event)
          level = 2
        }
        let path = 'M126 ' + supplyY(level)
        for (const edge of edges.reverse()) {
          path += ' H' + supplyX(edge.t) + ' V' + supplyY(edge.level)
        }
        return (
          <g transform={'translate(0,' + (index * 50 + 24) + ')'} key={name}>
            <text x="5" y="30">{name}</text>
            <path d={path + ' H' + supplyX(wave.now)} fill="none" stroke="#a5fb91" strokeWidth="2" />
          </g>
        )
      })}
      <text x="126" y="448">{start} ns</text>
      <text x="764" y="448" textAnchor="end">{start + 10 * sweep} ns</text>
    </svg>
  )
}

function ProbeReadout({ probe, sweep }: { probe: Probe; sweep: number }) {
  const { trace, selectedChip, selectChip, snapshot } = useApp()
  if (probe === '记录') return (
    <div className="sk-traces">
      {trace.length === 0 && <p>等待脉冲</p>}
      {trace.slice().reverse().map(entry => <p key={entry.id}>#{entry.cycle}　{entry.text}<br />{entry.detail}</p>)}
    </div>
  )
  if (probe === '内存') return (
    <div className="sk-ram">
      <p>AR {hex(snapshot.ar)}　PC {hex(snapshot.pc)}　IR {hex(snapshot.ir)}　OUT {hex(snapshot.outLatch)}</p>
      <p>R0 {hex(snapshot.r0)}　R1 {hex(snapshot.r1)}　R2 {hex(snapshot.r2)}　CY {snapshot.cy}　ZI {snapshot.zi}</p>
      <pre>{Array.from({ length: 16 }, (_, row) => hex(row * 16) + ' │ ' + snapshot.ram.slice(row * 16, row * 16 + 16).map(value => hex(value)).join(' ')).join('\n')}</pre>
    </div>
  )
  if (probe === '芯片') {
    const devices = board.deviceSnapshot()
    const chip = devices.find(item => item.ref === selectedChip) ?? devices[0]
    return (
      <div className="sk-traces">
        <select aria-label="被测芯片" value={chip.ref} onChange={event => selectChip(event.target.value)}>
          {devices.map(item => <option key={item.ref} value={item.ref}>{item.ref}　{item.kind}</option>)}
        </select>
        <p>{chip.note}</p>
        <table><tbody>{chip.pins.map(pin => <tr key={pin.name}><td>{pin.name}</td><td>{pin.net}</td><td>{pin.levelText}</td></tr>)}</tbody></table>
      </div>
    )
  }
  return <Waveform channel={probe} sweep={sweep} />
}

export function Scope() {
  const [probe, setProbe] = useState<Probe>('时序')
  const [sweep, setSweep] = useState(1)
  const { pulse, autoRunning, toggleContinuous, runUntilOutput, snapshot, toast } = useApp()
  return (
    <>
      <h1>数字示波器</h1>
      <div className="sk-scope">
        <div className="sk-crt"><ProbeReadout probe={probe} sweep={sweeps[sweep]} /></div>
        <aside>
          <div className="sk-measurements">
            {probes.map(name => <button className="sk-key" key={name} aria-pressed={probe === name} onClick={() => setProbe(name)}>{name}</button>)}
          </div>
          <label className="sk-dial">
            <span className="sk-knob" style={{ transform: 'rotate(' + (sweep - 2) * 60 + 'deg)' }} />
            <input type="range" aria-label="扫描时基" min={0} max={4} value={sweep} onChange={event => setSweep(Number(event.target.value))} />
            {sweeps[sweep]} ns/div
          </label>
          <button className="sk-key" onClick={pulse}>单脉冲</button>
          <button className="sk-key" disabled={!snapshot.selMicro} onClick={toggleContinuous}>{autoRunning ? '停止' : '连续运行'}</button>
          <button className="sk-key" disabled={!snapshot.selMicro} onClick={runUntilOutput}>运行至 OUT</button>
          {toast && toast.tone !== 'info' && <output>{toast.text}</output>}
        </aside>
      </div>
    </>
  )
}

const originalTable = dvccRom(false)
const revisedTable = dvccRom(true)

export function Programmer() {
  const { snapshot, writeRomWord, importProgram, setDecoderMode, loadDefaultRom, pulse, resetSystem } = useApp()
  const [address, setAddress] = useState(snapshot.upc)
  const [draft, setDraft] = useState<string>()
  const [message, setMessage] = useState('')
  const [reading, setReading] = useState(false)
  const [format, setFormat] = useState<ProgramFormat>('hex')
  const [marker, setMarker] = useState('$')
  const fileInput = useRef<HTMLInputElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const dvcc = snapshot.microMode === 'dvcc'
  const word = draft ?? microToHex(snapshot.rom[address])
  const valid = /^[0-9a-f]{6}$/i.test(word)
  const decoded = decodeMicro(valid ? parseInt(word, 16) : snapshot.rom[address])
  const binary = parseInt(word, 16).toString(2).padStart(24, '0')
  const io = (decoded.b1 << 1) | decoded.b0
  const content = serializeProgram({ rom: snapshot.rom, ram: snapshot.ram, mode: snapshot.microMode }, format, marker)

  function selectAddress(next: number) {
    setAddress(next)
    setDraft(undefined)
    setMessage('')
    grid.current?.children[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  function switchDecoder(mode: MicroMode) {
    setDecoderMode(mode)
    setMessage(mode === 'dvcc' ? 'B1B0 选择外设。' : 'B1B0 选择 ALU 的 A 输入。')
  }

  function loadTable(corrected: boolean) {
    importProgram({ rom: corrected ? revisedTable : originalTable, ram: {}, mode: 'dvcc' })
    selectAddress(0x0d)
    setMessage(corrected ? '表 3-6 修订 · 0DH 的 WE=1，STA 写入 RAM。' : '表 3-6 原表 · 0DH 的 WE=0，STA 无法写入 RAM。')
  }

  function commit() {
    if (!valid) return
    writeRomWord(address, parseInt(word, 16))
    setDraft(undefined)
    setMessage('已写入 ' + hex(address) + 'H')
  }
  async function load(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setReading(true)
    try {
      const data = parseProgram(new Uint8Array(await file.arrayBuffer()))
      if (!fileInput.current) return
      importProgram(data)
      setFormat(data.format)
      setMarker(data.marker)
      const addresses = Object.keys(data.rom)
      if (addresses.length) selectAddress(Number(addresses[0]))
      const status = `已导入 ROM ${addresses.length} 字、RAM ${Object.keys(data.ram).length} 字节`
      const matches = (table: Uint32Array) => table.subarray(0, 25).every((value, index) => data.rom[index] === value)
      if (data.mode === 'dvcc' && matches(originalTable)) setMessage(status + ' · 表 3-6 原表，0DH 的 WE=0')
      else if (data.mode === 'dvcc' && matches(revisedTable)) setMessage(status + ' · 表 3-6 修订，0DH 的 WE=1')
      else setMessage(status)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '文件读取失败')
    } finally {
      setReading(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(content)
      setMessage('已复制 ' + format.toUpperCase())
    } catch {
      setMessage('剪贴板不可用，请导出文件。')
    }
  }
  return (
    <>
      <h1>微程序编程器　<small>28C16 × 3</small></h1>
      <div className="sk-programmer">
        <div className="sk-rom" ref={grid}>
          {snapshot.rom.map((value, index) => (
            <button key={index} aria-pressed={index === address} data-active={index === snapshot.upc} onClick={() => selectAddress(index)}>
              <span>{hex(index)}</span>{microToHex(value)}
            </button>
          ))}
        </div>
        <aside>
          <div className="sk-measurements" role="group" aria-label="微指令译码">
            <button className="sk-key" aria-pressed={!dvcc} onClick={() => switchDecoder('legacy')}>本机译码</button>
            <button className="sk-key" aria-pressed={dvcc} onClick={() => switchDecoder('dvcc')}>DVCC 译码</button>
          </div>
          <div className="sk-rom-readout">
            <div>μPC {hex(snapshot.upc)}　μIR {microToHex(snapshot.mir)}</div>
            <label>{hex(address)}H　<input aria-label="微指令 HEX" maxLength={6} spellCheck={false} value={word}
              onFocus={event => event.target.select()} onChange={event => { setDraft(event.target.value.toUpperCase()); setMessage('') }}
              onKeyDown={event => { if (event.key === 'Enter') commit() }} /></label>
            {valid ? <>
              <p>{binary.match(/.{4}/g)?.join(' ')}</p>
              <div>S={binary.slice(0, 4)}　M={decoded.m}　CN={decoded.cn}　WE={decoded.we}</div>
              <div>B1B0={decoded.b1}{decoded.b0}　{dvcc ? '外设 ' + DVCC_IO_LABELS[io] : 'ALU(A) ' + ALU_A_LABELS[io]}</div>
              <div>A={decoded.a}　{(dvcc ? DVCC_A_LABELS : A_LABELS)[decoded.a]}</div>
              <div>B={decoded.b}　{(dvcc ? DVCC_B_LABELS : B_LABELS)[decoded.b]}</div>
              <div>C={decoded.c}　{(dvcc ? DVCC_C_LABELS : C_LABELS)[decoded.c]}</div>
              <div>UA={hex(decoded.ua)}H</div>
            </> : <p>请输入六位十六进制数。</p>}
          </div>
          <output>{message || '选择地址，编辑微指令后写入。'}</output>
          <div className="sk-measurements">
            <button className="sk-key" disabled={!valid} onClick={commit}>写入</button>
            <button className="sk-key" onClick={() => selectAddress(snapshot.upc)}>定位 μPC</button>
            <button className="sk-key" onClick={pulse}>单脉冲</button>
            <button className="sk-key" onClick={resetSystem}>总清</button>
          </div>
        </aside>
        <div className="sk-program-presets">
          <button className="sk-key" onClick={() => loadTable(false)}>表 3-6 原表<small>0DH · WE=0</small></button>
          <button className="sk-key" onClick={() => loadTable(true)}>表 3-6 修订<small>0DH · WE=1</small></button>
          <button className="sk-key" onClick={() => { loadDefaultRom(); selectAddress(0); setMessage('已恢复默认微程序') }}>
            恢复默认微程序<small>本机译码</small>
          </button>
        </div>
        <div className="sk-measurements sk-program-files">
          <button className="sk-key" disabled={reading} onClick={() => fileInput.current?.click()}>{reading ? '正在读取…' : '导入 HEX / TXT / DVC'}</button>
          <input hidden type="file" accept=".dvc,.txt,.hex,.rom" ref={fileInput} onChange={load} />
          <select aria-label="导出格式" value={format} onChange={event => setFormat(event.target.value as ProgramFormat)}>
            <option value="hex">HEX · 仅 ROM</option>
            <option value="txt">启东 TXT · 2 位地址</option>
            <option value="dvc">DVC · 4 位地址</option>
          </select>
          <button className="sk-key" onClick={copy}>复制 {format.toUpperCase()}</button>
          <a className="sk-key" download={'DVCC-2012.' + format} href={'data:text/plain;charset=utf-8,' + encodeURIComponent(content)}>导出 {format.toUpperCase()}</a>
        </div>
      </div>
    </>
  )
}
