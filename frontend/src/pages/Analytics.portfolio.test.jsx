import React, { Children, cloneElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Analytics from './Analytics'

vi.mock('react', async importOriginal => {
  const actual = await importOriginal()
  return { ...actual, useState: initial => actual.useState(initial === 'duplicates' ? 'investment' : initial) }
})
vi.mock('recharts', async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => children,
    // Charts have no size without a browser, so show each point's axis label and tooltip directly.
    AreaChart: ({ data, children }) => {
      const { content } = Children.toArray(children).find(child => child.type === actual.Tooltip).props
      return data.map(point => (
        <div key={point.date} data-axis-date={point.date}>
          {cloneElement(content, { active: true, label: point.date, payload: [{ name: 'Value', value: point.value, payload: point }] })}
        </div>
      ))
    },
    BarChart: () => null,
  }
})
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }))
vi.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({ t: key => key, settings: {}, pricePrimaryField: 'price_trend', currencySymbol: '€', formatPrice: value => `EUR ${value}` }) }))
vi.mock('@tanstack/react-query', async importOriginal => ({
  ...await importOriginal(),
  // The API sends UTC times without a zone.
  useQuery: ({ queryKey }) => ({ data: queryKey[0] === 'investment-tracker' ? [{ date: '2026-07-05T01:30:00.250000', value: 10, cost: 5, pnl: 5 }] : undefined }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ mutate: vi.fn() }),
}))
vi.mock('../components/AnalyticsSectionNav', () => ({ default: () => null }))

describe('Analytics portfolio history', () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ['America/Los_Angeles', 'Jul 4', 'Jul 4, 18:30'],
    ['Europe/Berlin', 'Jul 5', 'Jul 5, 03:30'],
  ])('labels UTC snapshots in the local time of %s', (timeZone, axisDate, tooltipDate) => {
    vi.stubEnv('TZ', timeZone)
    const markup = renderToStaticMarkup(<Analytics />)

    expect(markup).toContain(`data-axis-date="${axisDate}"`)
    expect(markup).toContain(`>${tooltipDate}</p>`)
  })
})
