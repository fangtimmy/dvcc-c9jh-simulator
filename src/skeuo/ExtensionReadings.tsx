import type { BoardSnapshot } from "../sim/board"
import { useApp } from "../store"
import { hex } from "./panel"
const EXT_CHIP_LABEL: Record<string, string> = {
  none: '未接', '8255': '8255 并行口', '8253': '8253 定时/计数器', '0809': 'ADC0809 模数转换',
  '0832': 'DAC0832 数模转换', '7132': 'IDT7132 双端口 RAM', '8212': 'CPLD 8212 并行口', epm240: 'EPM240 可重构 ALU',
}

export function ExtensionReadings({ snapshot, labId }: { snapshot: BoardSnapshot; labId: string }) {
  const setExtAnalog = useApp(state => state.setExtAnalog)
  const { ext, risc } = snapshot
  const showExt = ext.chip !== 'none'
  const showRisc = labId === 'lab17'
  if (!showExt && !showRisc) return null
  const row = (name: string, value: string | number) => (
    <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
  )
  const rows: Array<[string, string | number]> = []
  let title = EXT_CHIP_LABEL[ext.chip] ?? ext.chip
  if (ext.chip === '8255') {
    rows.push(['控制字', hex(ext.p8255.control)], ['A 口输入', hex(ext.p8255.portA || snapshot.kd)],
      ['B 口输出', hex(ext.p8255.portB)], ['C 口', hex(ext.p8255.portC)],
      ['最近端口', ext.portAddr === null ? '—' : hex(ext.portAddr) + (ext.lastOp === 'write' ? ' 写' : ext.lastOp === 'read' ? ' 读' : '')])
  } else if (ext.chip === '8253') {
    const c = 1
    rows.push(['通道1 控制字', hex(ext.p8253.control[c])], ['初值', hex(ext.p8253.reload[c] >> 8) + hex(ext.p8253.reload[c] & 0xff)],
      ['剩余计数', hex(ext.p8253.counter[c] >> 8) + hex(ext.p8253.counter[c] & 0xff)],
      ['OUT1 电平', ext.p8253.out[c] ? '1（高）' : '0（低）'], ['CLK 计数', ext.p8253.clk])
  } else if (ext.chip === '0809') {
    rows.push(['采样通道', ext.adc.channel], ['采样值', hex(ext.adc.sample)], ['EOC', ext.adc.eoc ? '1（完成）' : '0'])
  } else if (ext.chip === '0832') {
    rows.push(['D/A 数据', hex(ext.dac.value)], ['输出电压', ext.dac.voltage.toFixed(2) + ' V'])
  } else if (ext.chip === '7132') {
    rows.push(['左端口数据', hex(ext.dpram.leftData)], ['右端口数据', hex(ext.dpram.rightData)],
      ['[12H]', hex(ext.dpram.mem[0x12] ?? 0)], ['[2AH]', hex(ext.dpram.mem[0x2a] ?? 0)], ['仲裁等待', ext.dpram.contention ? '有冲突' : '无'])
  } else if (ext.chip === '8212') {
    rows.push(['8212 输出', hex(ext.out8212)])
  } else if (ext.chip === 'epm240') {
    rows.push(['A 寄存器', hex(ext.epm240.a)], ['B 寄存器', hex(ext.epm240.b)],
      ['KZ', ext.epm240.kz.toString(2).padStart(6, '0')], ['S 输出', hex(ext.epm240.s)],
      ['进位', ext.epm240.carry], ['ALUB', snapshot.main.ALUB === 0 ? '0（输出）' : '1（高阻）'])
  }
  return (
    <>
      {showExt && <>
        <h3>扩展区实测　{title}</h3>
        <dl className="sk-registers sk-ext" aria-label="扩展区实测值">
          {rows.map(([k, v]) => row(k, v))}
        </dl>
        {(ext.chip === '0809' || ext.chip === '0832') && (
          <label className="sk-ext-slider">
            <span>模拟电位器（ADC 输入 / 基准）</span>
            <input type="range" min={0} max={255} value={ext.analog}
              onChange={event => setExtAnalog(Number(event.target.value))} />
            <b>{hex(ext.analog)}H（{ext.analog}）</b>
          </label>
        )}
      </>}
      {showRisc && <>
        <h3>RISC 处理器实测</h3>
        <dl className="sk-registers sk-ext" aria-label="RISC 实测值">
          {[
            ['PC', hex(risc.pc)], ['IR', hex(risc.ir)], ['AR', hex(risc.ar)],
            ['R0', hex(risc.regs[0])], ['R1', hex(risc.regs[1])], ['R2', hex(risc.regs[2])],
            ['AC', hex(risc.regs[3])], ['机器周期', risc.cycles], ['节拍', risc.phase + (risc.secondCycle ? '（第二周期）' : '')],
            ['[0AH]', hex(risc.ram[0x0a] ?? 0)], ['[10H]', hex(risc.ram[0x10] ?? 0)], ['[11H]', hex(risc.ram[0x11] ?? 0)],
          ].map(([k, v]) => row(String(k), v))}
        </dl>
        <p className="sk-expected"><b>最近执行　</b>{risc.lastOp || '—'}</p>
      </>}
    </>
  )
}

