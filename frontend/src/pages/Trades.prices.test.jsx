import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Trades from './Trades'

const state = vi.hoisted(() => ({ field: 'price_trend', mutations: [] }))
const api = vi.hoisted(() => ({ createTrade: vi.fn(), updateTrade: vi.fn() }))

const card = { id: 'sv1-1_en', name: 'Test card', lang: 'en', price_market: 5, price_trend: 10, price_low: 2, price_avg1: 6, price_avg7: 7, price_avg30: 8 }
const queries = {
  collection: [{ id: 1, card, variant: 'Normal', condition: 'NM', quantity: 1 }],
  'trade-card-search': { data: [card] },
}

vi.mock('../api/client', async importOriginal => ({ ...await importOriginal(), ...api }))
vi.mock('../contexts/SettingsContext', () => ({ useSettings: () => ({ t: key => key, pricePrimaryField: state.field, currencySymbol: '€', exchangeRate: 1, formatPrice: value => `EUR ${Number(value).toFixed(2)}` }) }))
vi.mock('@tanstack/react-query', async importOriginal => ({
  ...await importOriginal(),
  useQuery: ({ queryKey }) => ({ data: queries[queryKey[0]] }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: options => {
    state.mutations.push(options)
    return { mutate: vi.fn() }
  },
}))
vi.mock('../components/CollectionCardImage', () => ({ CollectionCardIdentity: ({ name }) => <span>{name}</span> }))

const renderTrades = () => renderToStaticMarkup(<Trades />)

beforeEach(() => {
  state.field = 'price_trend'
  state.mutations = []
  vi.clearAllMocks()
})

describe('trade card pricing', () => {
  it.each([
    ['price_trend', '10.00'],
    ['price_market', '5.00'],
    ['price_low', '2.00'],
    ['price_avg1', '6.00'],
    ['price_avg7', '7.00'],
    ['price_avg30', '8.00'],
  ])('lists collection cards and search results at the selected %s', (field, amount) => {
    state.field = field
    expect(renderTrades().match(new RegExp(`>EUR ${amount}</div>`, 'g'))).toHaveLength(2)
  })

  it('sends the selected price type when a trade is created or edited', () => {
    state.field = 'price_low'
    renderTrades()
    state.mutations.forEach(({ mutationFn }) => mutationFn())
    expect(api.createTrade.mock.calls[0].at(-1)).toEqual({ price_field: 'price_low' })
    expect(api.updateTrade.mock.calls[0].at(-1)).toEqual({ price_field: 'price_low' })
  })
})
