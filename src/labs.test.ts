import { describe, expect, it } from 'bun:test'
import { READINGS, STEP_OBSERVATIONS } from './observations'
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


  for (const lab of LABS) {
    it('advances one page at a time and checks all readings for ' + lab.id, () => {
      const store = useApp.getState()
      store.selectLab(lab.id)
      const { pages } = useApp.getState()
      for (const [index, page] of pages.entries()) {
        if (page.action) {
          store.runGuideTask(true)
          store.runGuideTask()
        } else {
          const state = useApp.getState()
          expect(state.stepDone[page.step]).toBe(true)
          const readings = STEP_OBSERVATIONS[lab.id][page.step]
          expect(Object.keys(readings).length).toBeGreaterThan(0)
          for (const [name, expected] of Object.entries(readings)) {
            expect(READINGS[name].read(state.snapshot), name).toBe(expected)
          }
        }
        expect(useApp.getState().guideIndex).toBe(index)
        store.nextGuidePage()
      }
      expect(useApp.getState().finished[lab.id]).toBe(true)
    })
  }

  it('skips preset switches and waits for explicit navigation after physical controls', () => {
    const store = useApp.getState()
    store.selectLab('lab5')
    expect(useApp.getState().pages[0].action).toMatchObject({ name: 'LDAR', value: 1 })
    store.nextGuidePage()
    expect(useApp.getState().guideIndex).toBe(0)
    store.toggleMainSwitch('LDAR')
    expect(useApp.getState().guideIndex).toBe(0)
    store.nextGuidePage()
    store.nextGuidePage()
    expect(useApp.getState().guideIndex).toBe(1)
    const before = useApp.getState().snapshot.pulseCount
    store.pulse()
    expect(useApp.getState().stepDone[0]).toBe(false)
    store.nextGuidePage()
    expect(useApp.getState().snapshot.pulseCount).toBe(before + 1)
    expect(useApp.getState().stepDone[0]).toBe(true)
    expect(useApp.getState().pages[2].action).toBeUndefined()
  })

  it('reviews completed pages without replaying a partially completed cycle', () => {
    const store = useApp.getState()
    store.selectLab('lab8')
    store.runStep(0)
    store.nextGuidePage()
    const current = useApp.getState().guideIndex
    store.runGuideTask(true)
    store.viewGuidePage(current - 1)
    store.nextGuidePage()
    expect(useApp.getState().guideCount).toBe(1)
    store.runGuideTask()
    store.nextGuidePage()
    expect(useApp.getState().stepDone[1]).toBe(true)
    store.restartGuidePage()
    expect(useApp.getState().guideIndex).toBe(current)
    expect(useApp.getState().guideCount).toBe(0)
    expect(useApp.getState().stepDone[1]).toBe(false)
  })
})
