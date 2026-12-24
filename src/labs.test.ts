import { describe, expect, it } from 'vitest'
import { LABS } from './labs'
import { useApp } from './store'

describe('guided lab action sequences', () => {
  for (const lab of LABS) {
    it(`实验${lab.num ?? '·'} ${lab.title} 全部步骤可用一键演示完成`, () => {
      const store = useApp.getState()
      store.selectLab(lab.id)
      expect(useApp.getState().labId).toBe(lab.id)
      for (let run = 0; run < 2; run++) {
        store.runAllSteps()
        const after = useApp.getState()
        expect(after.stepDone).toEqual(lab.steps.map(() => true))
        expect(after.finished[lab.id]).toBe(true)
        expect(after.toast?.tone).toBe('success')
      }
    })
  }

  it('stops at the first failed observation when the loaded microprogram differs', () => {
    const store = useApp.getState()
    store.selectLab('lab8')
    store.writeRomWord(0x1a, 0)
    store.runAllSteps()
    const after = useApp.getState()
    expect(after.stepDone).toEqual([true, true, false, false, false])
    expect(after.toast?.tone).toBe('warn')
    expect(after.snapshot.rom[0x1a]).toBe(0)
  })
})
