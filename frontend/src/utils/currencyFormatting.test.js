import { describe, expect, it } from 'vitest'
import { createPriceRangeMatcher, currencySymbolFor, formatSelectedCurrency, rateForSelectedCurrency } from './currencyFormatting'

describe('selected-currency formatting', () => {
  it('uses Intl formatting for each selected currency', () => {
    for (const currency of ['DKK', 'CAD', 'JPY']) {
      const result = formatSelectedCurrency(10, currency, 1.25, 'en')
      const expected = new Intl.NumberFormat('en', {
        style: 'currency',
        currency,
      }).format(12.5)
      expect(result).toBe(expected)
      expect(result).not.toContain('EUR')
      expect(result).not.toContain('USD')
    }
  })

  it('marks a missing conversion as unavailable in the selected currency', () => {
    expect(formatSelectedCurrency(10, 'DKK', null, 'en')).toBe('Unavailable (DKK)')
  })

  it('does not reuse a saved quote while a new currency quote is pending', async () => {
    let resolveNewQuote
    const newQuote = new Promise(resolve => { resolveNewQuote = resolve })
    let quote = { rate: 6.8, currency: 'DKK' }
    const selectedCurrency = 'CAD'
    const formatted = () => formatSelectedCurrency(
      5,
      selectedCurrency,
      rateForSelectedCurrency(quote.rate, quote.currency, selectedCurrency),
      'en',
    )
    const applyQuote = newQuote.then(value => { quote = value })

    expect(formatted()).toBe('Unavailable (CAD)')
    resolveNewQuote({ rate: 1.25, currency: 'CAD' })
    await applyQuote
    expect(formatted()).toBe(formatSelectedCurrency(5, 'CAD', 1.25, 'en'))
  })

  it('uses a saved quote when it targets the selected currency', () => {
    expect(rateForSelectedCurrency(1.25, 'CAD', 'cad')).toBe(1.25)
  })

  it('keeps missing amounts separate from unavailable rates', () => {
    expect(formatSelectedCurrency(null, 'DKK', null, 'en')).toBe('-')
    expect(formatSelectedCurrency('invalid', 'DKK', 1, 'en')).toBe('-')
  })

  it('derives a currency input symbol for any valid currency', () => {
    const expected = new Intl.NumberFormat('en', {
      style: 'currency',
      currency: 'CAD',
      currencyDisplay: 'symbol',
    }).formatToParts(0).find((part) => part.type === 'currency')?.value
    expect(currencySymbolFor('CAD', 'en')).toBe(expected)
  })
})

describe('price range in the selected currency', () => {
  it('compares the typed bounds with the converted price', () => {
    // EUR 12.50 is shown as $13.75.
    expect(createPriceRangeMatcher('13', '', 'USD', 1.1)(12.5)).toBe(true)
    expect(createPriceRangeMatcher('14', '', 'USD', 1.1)(12.5)).toBe(false)
    expect(createPriceRangeMatcher('', '14', 'USD', 1.1)(12.5)).toBe(true)
    expect(createPriceRangeMatcher('', '13', 'USD', 1.1)(12.5)).toBe(false)
  })

  it.each([
    [12.5, 'USD', 1.0835, '$13.54', '13.54'],
    [1.5, 'USD', 1.17, '$1.76', '1.76'],
    [12.5, 'JPY', 163.21, '¥2,040', '2040'],
    [12.5, 'EUR', 1, '€12.50', '12.5'],
  ])('includes a price that is displayed exactly at the bound (EUR %d in %s at %d)', (price, currency, rate, displayed, bound) => {
    expect(formatSelectedCurrency(price, currency, rate, 'en')).toBe(displayed)
    expect(createPriceRangeMatcher(bound, bound, currency, rate)(price)).toBe(true)
  })

  it('compares amounts of 1,000 and more', () => {
    // EUR 12.50 is shown as ¥2,040.
    expect(createPriceRangeMatcher('2000', '', 'JPY', 163.21)(12.5)).toBe(true)
    expect(createPriceRangeMatcher('', '100', 'JPY', 163.21)(12.5)).toBe(false)
  })

  it('treats a card without a price as zero', () => {
    expect(createPriceRangeMatcher('1', '', 'USD', 1.1)(0)).toBe(false)
    expect(createPriceRangeMatcher('', '1', 'USD', 1.1)(0)).toBe(true)
  })

  it('matches no price while the exchange rate is unavailable', () => {
    expect(createPriceRangeMatcher('1', '', 'USD', null)(12.5)).toBe(false)
    expect(createPriceRangeMatcher('', '99', 'USD', null)(12.5)).toBe(false)
  })

  it('matches every price without bounds', () => {
    expect(createPriceRangeMatcher('', '', 'USD', 1.1)(12.5)).toBe(true)
    expect(createPriceRangeMatcher('', '', 'USD', null)(12.5)).toBe(true)
  })
})
