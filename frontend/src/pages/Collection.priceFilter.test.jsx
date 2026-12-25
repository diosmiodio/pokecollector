import React, { useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { formatSelectedCurrency } from '../utils/currencyFormatting'
import Collection from './Collection'

const state = vi.hoisted(() => ({ filters: {}, rate: 1.1, lateRate: null }))
const item = (id, price) => ({ id, card_id: id, card: { id, name: id, price_trend: price }, variant: 'Normal', condition: 'NM', quantity: 1 })
const items = [item('shown-at-13.75', 12.5), item('shown-at-11', 10)]

vi.mock('../contexts/SettingsContext', () => ({ useSettings: () => {
  const [exchangeRate, setExchangeRate] = useState(state.rate)
  // Renders the page again with the new rate, as if it arrived after the list.
  if (state.lateRate && exchangeRate !== state.lateRate) setExchangeRate(state.lateRate)
  return { t: key => key, settings: {}, currency: 'USD', exchangeRate, pricePrimaryField: 'price_trend', formatPrice: value => formatSelectedCurrency(value, 'USD', exchangeRate) }
} }))
vi.mock('../contexts/ConfirmDialogContext', () => ({ useConfirmDialog: () => vi.fn() }))
vi.mock('@tanstack/react-query', async importOriginal => ({
  ...await importOriginal(),
  useQuery: ({ queryKey }) => ({ data: queryKey[0] === 'collection' ? items : undefined }),
  useQueryClient: () => ({ invalidateQueries: vi.fn(), getQueryData: vi.fn() }),
  useMutation: () => ({ mutate: vi.fn() }),
}))
vi.mock('../hooks/useDynamicFilterUrlState', () => ({ useDynamicFilterUrlState: definitions => ({
  filters: { ...Object.fromEntries(Object.entries(definitions).map(([key, definition]) => [key, definition.default])), ...state.filters },
  searchParams: new URLSearchParams(),
}) }))
vi.mock('../hooks/useVisibleTcgdexLanguages', () => ({ useVisibleTcgdexLanguages: () => ['en'] }))
vi.mock('../hooks/useListScrollRestoration', () => ({ useListScrollRestoration: () => ({ saveScrollPosition: vi.fn() }) }))
vi.mock('../components/TabNav', () => ({ default: () => null }))
vi.mock('../components/WindowedCardGrid', () => ({ default: ({ items }) => items.map(({ id }) => <span key={id} data-card={id} />) }))

const visibleCards = () => [...renderToStaticMarkup(<Collection />).matchAll(/data-card="([^"]+)"/g)].map(match => match[1])

describe('Collection price filter', () => {
  beforeEach(() => {
    state.filters = {}
    state.rate = 1.1
    state.lateRate = null
  })

  it('compares the minimum with the price shown in the selected currency', () => {
    state.filters = { filterMinPrice: '13' }
    expect(visibleCards()).toEqual(['shown-at-13.75'])
  })

  it('compares the maximum with the price shown in the selected currency', () => {
    state.filters = { filterMaxPrice: '13' }
    expect(visibleCards()).toEqual(['shown-at-11'])
  })

  it('shows no card as a match while the exchange rate is unavailable', () => {
    state.filters = { filterMaxPrice: '99' }
    state.rate = null
    expect(visibleCards()).toEqual([])
  })

  it('shows every card without a price filter, also when the exchange rate is unavailable', () => {
    state.rate = null
    expect(visibleCards()).toHaveLength(2)
  })

  it('filters again when the exchange rate arrives after the list', () => {
    state.filters = { filterMinPrice: '13' }
    state.rate = null
    state.lateRate = 1.1
    expect(visibleCards()).toEqual(['shown-at-13.75'])
  })
})
