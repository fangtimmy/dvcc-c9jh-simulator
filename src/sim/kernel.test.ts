import { describe, expect, it } from 'bun:test'
import { Simulator, type Level } from './kernel'

describe('bounded waveform history', () => {
  it('retains the latest 40,000 events in chronological order after wrapping', () => {
    const sim = new Simulator()
    const net = sim.addNet('CLK')
    const driver = sim.driverKey()
    sim.watch([net])
    for (let index = 0; index < 80017; index++) {
      sim.time = index
      sim.drive(net, driver, (index % 2) as Level)
    }
    const events = sim.waveEvents()
    expect(events).toHaveLength(40000)
    expect(events[0]).toMatchObject({ t: 40017, level: 1 })
    expect(events.at(-1)).toMatchObject({ t: 80016, level: 0 })
    expect(events.every((event, index) => index === 0 || event.t === events[index - 1].t + 1)).toBe(true)
  })
})
