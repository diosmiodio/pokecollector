import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import CardPriceDetails, { cardmarketPriceBreakdown, tcgplayerPriceBreakdown } from './CardPriceDetails'

const state = vi.hoisted(() => ({ language: 'en' }))

vi.mock('../../contexts/SettingsContext', () => ({
  useSettings: () => ({
    t: key => key,
    language: state.language,
    formatPrice: value => `DKK ${Number(value).toFixed(2)}`,
    formatUsdPrice: value => `DKK ${Number(value).toFixed(2)}`,
    pricePrimary: 'trend',
    pricePrimaryField: 'price_trend',
  }),
}))

// Charts have no size without a browser, so expose the date labels directly.
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => children,
  AreaChart: ({ children }) => createElement('svg', null, children),
  Area: () => null,
  YAxis: () => null,
  XAxis: ({ tickFormatter }) => createElement('text', { 'data-axis-date': tickFormatter('2026-12-24') }),
  Tooltip: ({ labelFormatter }) => createElement('text', { 'data-tooltip-date': labelFormatter('2026-12-24') }),
}))

const card = {
  id: 42,
  name: 'Lugia V',
  number: '138',
  set_id: 'swsh12',
  price_trend: 16.23,
  price_market: 20.43,
  price_avg1: 16.67,
  price_avg7: 16.52,
  price_avg30: 19.41,
  price_low: 7.5,
  price_trend_holo: 18.1,
  price_market_holo: 19.2,
  price_tcg_normal_market: 9.5,
  price_tcg_reverse_market: 11.25,
  price_tcg_holo_market: 14,
  cardmarket_products: [{ product_id: 12345, variant: 'Holo' }],
}

function renderPriceDetails(props = {}, priceHistory) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  if (priceHistory) queryClient.setQueryData(['price-history', props.card.id], priceHistory)
  return renderToStaticMarkup(createElement(
    QueryClientProvider,
    { client: queryClient },
    createElement(CardPriceDetails, { card, variant: 'Holo', ...props }),
  ))
}

describe('CardPriceDetails', () => {
  it('labels the converted first-edition fallback as TCGPlayer, not Cardmarket', () => {
    const markup = renderPriceDetails({
      card: { id: 42, lang: 'en', price_tcg_normal_market: 4, price_tcg_first_edition_market: 8, price_tcg_usd_to_eur: 0.9 },
      variant: 'First Edition',
    })
    expect(markup).toContain('data-price-source="tcgplayer"')
    expect(markup).toContain('DKK 7.20')
    expect(markup).toContain('First Edition')
    expect(markup).not.toContain('prices.cardmarketTitle')
  })
  it('renders the shared Cardmarket, purchase, and TCGPlayer information', () => {
    const markup = renderPriceDetails()

    expect(markup).toContain('prices.cardmarketTitle')
    expect(markup).toContain('DKK 16.23')
    expect(markup).toContain('cardmarket.buy')
    expect(markup).toContain('TCGPlayer')
    expect(markup).toContain('DKK 9.50')
    expect(markup).toContain('DKK 11.25')
    expect(markup).toContain('DKK 14.00')
  })

  it('keeps collection-specific content as a thin addition to the shared details', () => {
    const markup = renderPriceDetails({
      summary: createElement('div', null, 'Purchase price and collection value'),
    })

    expect(markup).toContain('Purchase price and collection value')
    expect(markup).toContain('prices.cardmarketTitle')
    expect(markup).toContain('TCGPlayer')
  })

  it('omits the primary price when only secondary Cardmarket values exist', () => {
    const secondaryOnlyCard = {
      ...card,
      price_trend: null,
      price_market: null,
      price_trend_holo: null,
      price_market_holo: null,
      price_avg1: 12.34,
      price_avg7: null,
      price_avg30: null,
      price_low: null,
    }
    const markup = renderPriceDetails({ card: secondaryOnlyCard, variant: 'Normal' })

    expect(markup).toContain('DKK 12.34')
    expect(markup).not.toContain('DKK 0.00')
  })
})

describe('price history dates', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    state.language = 'en'
  })

  it.each([
    ['en', 'America/Los_Angeles', '12/24', 'Dec 24, 2026'],
    ['de', 'America/Los_Angeles', '24.12.', '24. Dez. 2026'],
    ['fr', 'Pacific/Auckland', '24/12', '24 déc. 2026'],
    ['not_a_locale', 'America/Los_Angeles', '12/24', 'Dec 24, 2026'],
  ])('shows the stored day in the app language (%s, %s)', (language, timeZone, axisDate, tooltipDate) => {
    vi.stubEnv('TZ', timeZone)
    state.language = language
    const markup = renderPriceDetails(
      { card: { ...card, id: 'swsh12-138' } },
      [{ date: '2026-12-24', price_trend: 16.23 }],
    )

    expect(markup).toContain(`data-axis-date="${axisDate}"`)
    expect(markup).toContain(`data-tooltip-date="${tooltipDate}"`)
  })
})

describe('price breakdowns', () => {
  it('uses reverse-holo Cardmarket values for a reverse-holo owned copy', () => {
    expect(cardmarketPriceBreakdown(card, 'Reverse Holo')).toEqual([
      { key: 'trend', val: 18.1 },
      { key: 'avg', val: 19.2 },
    ])
  })

  it('falls back to the regular Cardmarket values when reverse prices are unavailable', () => {
    const withoutReversePrices = { ...card, price_trend_holo: null, price_market_holo: null }
    expect(cardmarketPriceBreakdown(withoutReversePrices, 'Reverse Holo')).toEqual([
      { key: 'trend', val: 16.23 },
      { key: 'avg', val: 20.43 },
      { key: 'avg1', val: 16.67 },
      { key: 'avg7', val: 16.52 },
      { key: 'avg30', val: 19.41 },
      { key: 'low', val: 7.5 },
    ])
  })

  it('normalizes the three supported TCGPlayer variants', () => {
    expect(tcgplayerPriceBreakdown(card)).toEqual([
      { key: 'tcg-normal', val: 9.5, label: 'Normal' },
      { key: 'tcg-reverse', val: 11.25, label: 'Reverse' },
      { key: 'tcg-holo', val: 14, label: 'Holo' },
    ])
  })
})
