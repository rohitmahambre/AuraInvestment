import type { ExchangeRates, InvestmentCurrency } from '../types';

const FALLBACK_RATES: ExchangeRates = {
  INR: 90.0,
  EUR: 1.0,
  USD: 1.08,
  JPY: 165.0,
  date: new Date().toISOString().split('T')[0]
};

export const fetchExchangeRates = async (): Promise<ExchangeRates> => {
  try {
    const response = await fetch('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=INR,USD,JPY');
    if (!response.ok) {
      // Try alternative domain if frankfurter.dev is down
      const altResponse = await fetch('https://api.frankfurter.app/latest?base=EUR&symbols=INR,USD,JPY');
      if (!altResponse.ok) throw new Error('API failed');
      const data = await altResponse.json();
      return {
        INR: data.rates.INR,
        EUR: 1.0,
        USD: data.rates.USD,
        JPY: data.rates.JPY ?? FALLBACK_RATES.JPY,
        date: data.date
      };
    }
    const data = await response.json();
    return {
      INR: data.rates.INR,
      EUR: 1.0,
      USD: data.rates.USD,
      JPY: data.rates.JPY ?? FALLBACK_RATES.JPY,
      date: data.date
    };
  } catch (error) {
    console.warn('Failed to fetch real-time exchange rates, using fallback values.', error);
    return FALLBACK_RATES;
  }
};

const getRateToEur = (currency: InvestmentCurrency, rates: ExchangeRates): number => {
  if (currency === 'EUR') return 1.0;
  return rates[currency] ?? FALLBACK_RATES[currency] ?? 1.0;
};

export const convertCurrency = (
  amount: number,
  from: InvestmentCurrency,
  to: InvestmentCurrency,
  rates: ExchangeRates
): number => {
  if (from === to) return amount;

  const amountInEur = amount / getRateToEur(from, rates);
  return amountInEur * getRateToEur(to, rates);
};

export const formatCurrency = (amount: number, currency: InvestmentCurrency): string => {
  const locales: Record<InvestmentCurrency, string> = {
    INR: 'en-IN',
    EUR: 'de-DE',
    USD: 'en-US',
    JPY: 'ja-JP'
  };

  const formattingOptions: Intl.NumberFormatOptions = {
    style: 'currency',
    currency: currency,
    maximumFractionDigits: 0
  };

  return new Intl.NumberFormat(locales[currency] || 'en-US', formattingOptions).format(amount);
};

const HISTORICAL_EUR_RATES: Record<Exclude<InvestmentCurrency, 'EUR'>, Record<number, number>> = {
  INR: { 2021: 87.5, 2022: 82.5, 2023: 89.2, 2024: 90.8, 2025: 89.5 },
  USD: { 2021: 1.18, 2022: 1.05, 2023: 1.08, 2024: 1.09, 2025: 1.07 },
  JPY: { 2021: 130.0, 2022: 138.0, 2023: 152.0, 2024: 163.0, 2025: 162.0 }
};

const getHistoricalEurRate = (
  currency: InvestmentCurrency,
  year: number,
  rates: ExchangeRates
): number => {
  if (currency === 'EUR') return 1.0;
  const table = HISTORICAL_EUR_RATES[currency];
  if (year <= 2021) return table[2021];
  if (year in table) return table[year];
  return getRateToEur(currency, rates);
};

export const getHistoricalRate = (
  from: InvestmentCurrency,
  to: InvestmentCurrency,
  dateStr?: string,
  rates?: ExchangeRates
): number => {
  if (from === to) return 1;
  if (!dateStr || !rates) return convertCurrency(1, from, to, rates || FALLBACK_RATES);

  const year = parseInt(dateStr.split('-')[0]) || 2026;
  const amountInEur = 1 / getHistoricalEurRate(from, year, rates);
  return amountInEur * getHistoricalEurRate(to, year, rates);
};

