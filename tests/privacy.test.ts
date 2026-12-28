import { describe, it, expect, vi } from 'vitest'
import { release, releaseSteps } from '@helix/privacy'
import { standard } from '@helix/shared'
import { POST } from '../apps/web/app/api/query/route'

describe('query explanation', () => {
  it('retains safe cumulative totals including unchanged steps and differences of ten', () => {
    expect(releaseSteps(100, [90, 90, 30, 10], 'and')).toEqual([90, 90, 30, 10])
    expect(releaseSteps(100, [10, 50, 90, 100], 'or')).toEqual([10, 50, 90, 100])
  })
  it('removes intermediate totals if any count or difference would expose a small group', () => {
    expect(releaseSteps(100, [99, 80, 50], 'and')).toEqual([null, null, 50])
    expect(releaseSteps(100, [70, 69, 30], 'and')).toEqual([null, null, 30])
    expect(releaseSteps(100, [5, 50, 80], 'or')).toEqual([null, null, 80])
    expect(releaseSteps(100, [20, 50, 59], 'or')).toEqual([null, null, 59])
    expect(releaseSteps(100, [50, 9], 'and')).toEqual([null, null])
    expect(releaseSteps(100, [50, 98], 'or')).toEqual([null, null])
  })
})

describe('repeat requests', () => {
  const groups = { age: {}, gender: {}, lab: {} }
  it('withholds the whole result for a small complement', () => {
    expect(release(91, 100, 18, groups)).toEqual({ suppressed: true })
    expect(release(90, 100, 18, groups).suppressed).toBe(false)
    expect(release(100, 100, 18, groups).suppressed).toBe(false)
  })
  it('refuses unexpected fields and limits bursts, then resets after one minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const req = () =>
        new Request('http://localhost/api/query', {
          method: 'POST',
          body: JSON.stringify({ ...standard, patient: 'private-id' }),
        })
      for (let n = 0; n < 45; n++) {
        const response = await POST(req())
        expect(response.status).toBe(400)
        expect(await response.text()).not.toContain('private-id')
      }
      expect((await POST(req())).status).toBe(429)
      vi.setSystemTime(Date.now() + 60_001)
      expect((await POST(req())).status).toBe(400)
      const oversize = new Request('http://localhost/api/query', {
        method: 'POST',
        body: 'é'.repeat(1200),
      })
      expect((await POST(oversize)).status).toBe(413)
    } finally {
      vi.useRealTimers()
    }
  })
})
