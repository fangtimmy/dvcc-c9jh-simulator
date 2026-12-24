import { describe, expect, it } from 'vitest'
import { LABS } from './labs'
import { useApp } from './store'

describe('guided lab action sequences', () => {
  for (const lab of LABS) {
    it(`实验${lab.num ?? '·'} ${lab.title} 全部步骤可用一键演示完成`, () => {
      const store = useApp.getState()
      store.selectLab(lab.id)
      expect(useApp.getState().labId).toBe(lab.id)
      useApp.getState().runAllSteps()
      const after = useApp.getState()
      expect(after.stepDone).toEqual(lab.steps.map(() => true))
      if (lab.steps.length > 0) expect(after.finished[lab.id]).toBe(true)
    })
  }
})
