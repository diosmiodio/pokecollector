import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { format } from 'date-fns'
import { parseServerTime } from './serverTime'

describe('parseServerTime', () => {
  beforeEach(() => vi.stubEnv('TZ', 'America/Los_Angeles'))
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    '2026-08-10T08:00:00',
    '2026-08-10T08:00:00.000000',
    '2026-08-10T08:00:00Z',
    '2026-08-10T10:00:00+02:00',
  ])('reads %s as the same moment', value => {
    expect(parseServerTime(value).toISOString()).toBe('2026-08-10T08:00:00.000Z')
  })

  it('keeps a plain date on its calendar day', () => {
    expect(format(parseServerTime('2026-08-10'), 'yyyy-MM-dd')).toBe('2026-08-10')
  })
})
