import { COUNTRY_CODES } from './country-codes';

export const COUNTRY_OPTIONS = COUNTRY_CODES
  .filter((c, i, arr) => arr.findIndex((x) => x.name === c.name) === i)
  .map((country) => ({
    value: country.name,
    label: country.flag ? `${country.flag} ${country.name}` : country.name,
  }));

export const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR (₹)' },
  { value: 'USD', label: 'USD ($)' },
  { value: 'EUR', label: 'EUR (€)' },
  { value: 'GBP', label: 'GBP (£)' },
  { value: 'AED', label: 'AED (د.إ)' },
  { value: 'JPY', label: 'JPY (¥)' },
  { value: 'CNY', label: 'CNY (¥)' },
  { value: 'CAD', label: 'CAD (CA$)' },
  { value: 'AUD', label: 'AUD (A$)' },
  { value: 'SGD', label: 'SGD (S$)' },
];

export const UNIT_OPTIONS = ['pcs', 'unit', 'set', 'kg', 'ton', 'meter', 'liter', 'box', 'roll', 'pair'].map((unit) => ({
  value: unit,
  label: unit,
}));
